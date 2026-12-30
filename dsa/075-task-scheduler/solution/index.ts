// Reference solution for 075 · Task Scheduler.

function checkN(n: number): void {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be an integer >= 0');
}

function countLabels(tasks: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of tasks) counts.set(t, (counts.get(t) ?? 0) + 1);
  return counts;
}

// The most frequent label(s) decide the shape:
//   A _ _ A _ _ A        (maxCount - 1) blocks of (n + 1) slots,
//   A B _ A B _ A B      plus one slot per label that ties for the max count.
// If there are enough other tasks to fill every gap, there is no idle at all.
export function leastInterval(tasks: string[], n: number): number {
  checkN(n);
  if (tasks.length === 0) return 0;
  const counts = countLabels(tasks);
  let maxCount = 0;
  let numMax = 0;
  for (const c of counts.values()) {
    if (c > maxCount) {
      maxCount = c;
      numMax = 1;
    } else if (c === maxCount) {
      numMax++;
    }
  }
  return Math.max(tasks.length, (maxCount - 1) * (n + 1) + numMax);
}

interface Item {
  label: string;
  left: number;
}

// Max-heap by remaining count; ties by label so the output is deterministic.
const better = (a: Item, b: Item) => a.left > b.left || (a.left === b.left && a.label < b.label);

class ItemHeap {
  private readonly a: Item[] = [];

  get size(): number {
    return this.a.length;
  }

  push(x: Item): void {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!better(x, a[p]!)) break;
      a[i] = a[p]!;
      i = p;
    }
    a[i] = x;
  }

  pop(): Item {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      let i = 0;
      const n = a.length;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && better(a[r]!, a[l]!) ? r : l;
        if (!better(a[c]!, last)) break;
        a[i] = a[c]!;
        i = c;
      }
      a[i] = last;
    }
    return top;
  }
}

// Greedy: in each slot, run the available label with the most runs left.
// Labels that just ran wait in a FIFO queue until their cooldown ends.
export function schedule(tasks: string[], n: number): (string | null)[] {
  checkN(n);
  const heap = new ItemHeap();
  for (const [label, left] of countLabels(tasks)) heap.push({ label, left });

  const out: (string | null)[] = [];
  const cooling: { item: Item; readyAt: number }[] = [];
  let head = 0; // index of the front of the `cooling` queue
  let time = 0;
  while (heap.size > 0 || head < cooling.length) {
    while (head < cooling.length && cooling[head]!.readyAt <= time) heap.push(cooling[head++]!.item);
    if (heap.size > 0) {
      const item = heap.pop();
      out.push(item.label);
      item.left--;
      if (item.left > 0) cooling.push({ item, readyAt: time + n + 1 });
    } else {
      out.push(null);
    }
    time++;
  }
  return out;
}
