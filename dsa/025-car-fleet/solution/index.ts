export function carFleet(target: number, position: number[], speed: number[]): number {
  if (position.length !== speed.length) throw new RangeError('position and speed lengths differ');
  const n = position.length;
  const seen = new Set<number>();
  for (let i = 0; i < n; i++) {
    const p = position[i]!;
    if (p < 0 || p >= target) throw new RangeError(`position ${p} out of range`);
    if (speed[i]! <= 0) throw new RangeError(`speed must be positive`);
    if (seen.has(p)) throw new RangeError(`duplicate position ${p}`);
    seen.add(p);
  }
  // Closest car to the target first.
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => position[b]! - position[a]!);
  let fleets = 0;
  let slowestAhead = 0; // arrival time of the fleet directly ahead
  for (const i of order) {
    const time = (target - position[i]!) / speed[i]!;
    // Arriving strictly later means this car can't catch the fleet ahead: it leads a new fleet.
    if (time > slowestAhead) {
      fleets++;
      slowestAhead = time;
    }
  }
  return fleets;
}

export function collisionTimes(cars: Array<[number, number]>): number[] {
  const n = cars.length;
  const answer = new Array<number>(n).fill(-1);
  // Candidate cars ahead that car i might hit, nearest first on top.
  const stack: number[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const [p, v] = cars[i]!;
    while (stack.length > 0) {
      const j = stack[stack.length - 1]!;
      const [pj, vj] = cars[j]!;
      // Can't catch j if we're not faster. If we catch j only after j has already merged
      // into the car ahead of it, j (as a separate line) no longer matters either.
      if (v <= vj) {
        stack.pop();
        continue;
      }
      const t = (pj - p) / (v - vj);
      if (answer[j]! > 0 && t > answer[j]!) {
        stack.pop();
        continue;
      }
      answer[i] = t;
      break;
    }
    stack.push(i);
  }
  return answer;
}
