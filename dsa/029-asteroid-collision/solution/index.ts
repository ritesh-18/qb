export function asteroidCollision(asteroids: number[]): number[] {
  // Survivors so far. A right-mover on top may still be hit by a later left-mover.
  const stack: number[] = [];
  for (const a of asteroids) {
    if (a === 0) throw new RangeError('asteroid size must be non-zero');
    let alive = true;
    while (alive && a < 0 && stack.length > 0 && stack[stack.length - 1]! > 0) {
      const top = stack[stack.length - 1]!;
      if (top < -a) stack.pop(); // top explodes, keep checking
      else {
        if (top === -a) stack.pop(); // both explode
        alive = false;
      }
    }
    if (alive) stack.push(a);
  }
  return stack;
}

export function robotCollisions(positions: number[], healths: number[], directions: string): number[] {
  const n = positions.length;
  if (healths.length !== n || directions.length !== n) throw new RangeError('input lengths differ');
  const hp = [...healths];
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => positions[a]! - positions[b]!);
  const rightMovers: number[] = []; // indices of robots moving right that are still alive
  for (const i of order) {
    if (directions[i] === 'R') {
      rightMovers.push(i);
      continue;
    }
    // i moves left: fight right-movers from the nearest outwards.
    while (hp[i]! > 0 && rightMovers.length > 0) {
      const j = rightMovers[rightMovers.length - 1]!;
      if (hp[j]! < hp[i]!) {
        rightMovers.pop();
        hp[j] = 0;
        hp[i]! -= 1;
      } else if (hp[j]! > hp[i]!) {
        hp[i] = 0;
        hp[j]! -= 1;
      } else {
        rightMovers.pop();
        hp[i] = 0;
        hp[j] = 0;
      }
    }
  }
  return hp.filter((h) => h > 0);
}
