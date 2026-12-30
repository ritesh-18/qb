export type Point = [number, number];

function validatePoints(points: Point[]): void {
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError(`coordinates must be finite numbers, got [${x}, ${y}]`);
  }
}

/**
 * Dense Prim's algorithm: O(n²) time, O(n) memory, and no edge list.
 * best[v] = cheapest cable from v to any point already in the tree.
 * `sameGroup`, if given, gives a group id per point; points in the tree's groups join for free.
 */
function densePrim(points: Point[], group?: Int32Array): number {
  const n = points.length;
  if (n <= 1) return 0;
  const xs = new Float64Array(n), ys = new Float64Array(n);
  points.forEach(([x, y], i) => { xs[i] = x; ys[i] = y; });
  const best = new Float64Array(n).fill(Infinity);
  const inTree = new Uint8Array(n);
  best[0] = 0;
  let total = 0;
  for (let added = 0; added < n; added++) {
    // Pick the cheapest point not yet in the tree.
    let u = -1;
    for (let v = 0; v < n; v++) if (!inTree[v] && (u === -1 || best[v]! < best[u]!)) u = v;
    inTree[u] = 1;
    total += best[u]!;
    const ux = xs[u]!, uy = ys[u]!;
    const gu = group ? group[u]! : -1;
    // Update every outside point's cheapest link using the new tree point.
    for (let v = 0; v < n; v++) {
      if (inTree[v]) continue;
      const d = group && group[v] === gu ? 0 : Math.abs(ux - xs[v]!) + Math.abs(uy - ys[v]!);
      if (d < best[v]!) best[v] = d;
    }
  }
  return total;
}

export function minCostConnectPoints(points: Point[]): number {
  validatePoints(points);
  return densePrim(points);
}

export function minCostWithExisting(points: Point[], existing: [number, number][]): number {
  validatePoints(points);
  const n = points.length;
  // Union-find over the free cables to label each point with its group.
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) { parent[x] = parent[parent[x]!]!; x = parent[x]!; }
    return x;
  };
  for (const [a, b] of existing) {
    for (const i of [a, b]) {
      if (!Number.isInteger(i) || i < 0 || i >= n) throw new RangeError(`point index ${i} is out of range [0, ${n})`);
    }
    parent[find(a)] = find(b);
  }
  const group = new Int32Array(n);
  for (let i = 0; i < n; i++) group[i] = find(i);
  return densePrim(points, group);
}
