export type Period = 'all' | 'day' | 'week';

export interface Entry {
  player: string;
  score: number;
  rank: number; // 1-based
}

export interface LeaderboardOptions {
  now?: () => number;
}

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
// 1970-01-01 was a Thursday. Shifting by 3 days makes weeks start on Monday (UTC).
const MONDAY_SHIFT_MS = 3 * DAY_MS;

interface Rec {
  player: string;
  score: number;
  at: number; // when the current score was reached
  seq: number; // global tie breaker for updates at the same timestamp
}

/** a comes before b in the ranking: higher score, then reached earlier. */
function before(a: Rec, b: Rec): boolean {
  if (a.score !== b.score) return a.score > b.score;
  if (a.at !== b.at) return a.at < b.at;
  return a.seq < b.seq;
}

interface TNode {
  rec: Rec;
  prio: number;
  size: number;
  left: TNode | null;
  right: TNode | null;
}

const size = (n: TNode | null) => (n ? n.size : 0);
const update = (n: TNode) => {
  n.size = 1 + size(n.left) + size(n.right);
};

/**
 * Treap (randomised balanced BST) ordered by ranking, with subtree sizes,
 * so insert, delete, rank-of and k-th are all O(log n) expected.
 */
class OrderedRanking {
  private root: TNode | null = null;
  // Deterministic xorshift priorities keep runs reproducible.
  private seed = 0x9e3779b9;

  private rand(): number {
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x >>> 0;
    return this.seed;
  }

  get count(): number {
    return size(this.root);
  }

  /** Split into (< rec, >= rec) by ranking order. */
  private split(n: TNode | null, rec: Rec): [TNode | null, TNode | null] {
    if (!n) return [null, null];
    if (before(n.rec, rec)) {
      const [l, r] = this.split(n.right, rec);
      n.right = l;
      update(n);
      return [n, r];
    }
    const [l, r] = this.split(n.left, rec);
    n.left = r;
    update(n);
    return [l, n];
  }

  private merge(a: TNode | null, b: TNode | null): TNode | null {
    if (!a) return b;
    if (!b) return a;
    if (a.prio > b.prio) {
      a.right = this.merge(a.right, b);
      update(a);
      return a;
    }
    b.left = this.merge(a, b.left);
    update(b);
    return b;
  }

  insert(rec: Rec): void {
    const [l, r] = this.split(this.root, rec);
    const node: TNode = { rec, prio: this.rand(), size: 1, left: null, right: null };
    this.root = this.merge(this.merge(l, node), r);
  }

  delete(rec: Rec): void {
    const [l, r] = this.split(this.root, rec); // r starts with rec (records are unique)
    const [, rest] = this.splitFirst(r);
    this.root = this.merge(l, rest);
  }

  private splitFirst(n: TNode | null): [TNode | null, TNode | null] {
    if (!n) return [null, null];
    if (!n.left) {
      const rest = n.right;
      n.right = null;
      update(n);
      return [n, rest];
    }
    const [first, rest] = this.splitFirst(n.left);
    n.left = rest;
    update(n);
    return [first, n];
  }

  /** 0-based position of rec. */
  indexOf(rec: Rec): number {
    let idx = 0;
    let n = this.root;
    while (n) {
      if (n.rec === rec) return idx + size(n.left);
      if (before(rec, n.rec)) n = n.left;
      else {
        idx += size(n.left) + 1;
        n = n.right;
      }
    }
    return -1;
  }

  at(index: number): Rec | undefined {
    let n = this.root;
    let i = index;
    while (n) {
      const ls = size(n.left);
      if (i < ls) n = n.left;
      else if (i === ls) return n.rec;
      else {
        i -= ls + 1;
        n = n.right;
      }
    }
    return undefined;
  }
}

class Board {
  readonly recs = new Map<string, Rec>();
  readonly order = new OrderedRanking();

  add(player: string, points: number, at: number, seq: number): void {
    const old = this.recs.get(player);
    if (old) this.order.delete(old);
    const rec: Rec = { player, score: (old?.score ?? 0) + points, at, seq };
    this.recs.set(player, rec);
    this.order.insert(rec);
  }

  remove(player: string): boolean {
    const rec = this.recs.get(player);
    if (!rec) return false;
    this.order.delete(rec);
    this.recs.delete(player);
    return true;
  }

  entry(index: number): Entry | undefined {
    const rec = this.order.at(index);
    return rec && { player: rec.player, score: rec.score, rank: index + 1 };
  }
}

export class Leaderboard {
  private readonly now: () => number;
  private readonly all = new Board();
  private readonly windows = new Map<string, Board>(); // "day:123" / "week:45"
  private seq = 0;

  constructor(options: LeaderboardOptions = {}) {
    this.now = options.now ?? Date.now;
  }

  get size(): number {
    return this.all.recs.size;
  }

  addScore(player: string, points: number): number {
    if (!Number.isFinite(points)) throw new RangeError('points must be a finite number');
    const t = this.now();
    const seq = this.seq++;
    this.all.add(player, points, t, seq);
    for (const key of [this.windowKey('day', t), this.windowKey('week', t)]) {
      let board = this.windows.get(key);
      if (!board) this.windows.set(key, (board = new Board()));
      board.add(player, points, t, seq);
    }
    this.dropOldWindows(t);
    return this.all.recs.get(player)!.score;
  }

  score(player: string, period: Period = 'all'): number | undefined {
    return this.board(period)?.recs.get(player)?.score;
  }

  rank(player: string, period: Period = 'all'): number | undefined {
    const board = this.board(period);
    const rec = board?.recs.get(player);
    return rec && board!.order.indexOf(rec) + 1;
  }

  top(k: number, period: Period = 'all'): Entry[] {
    if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
    const board = this.board(period);
    const out: Entry[] = [];
    for (let i = 0; board && i < Math.min(k, board.order.count); i++) out.push(board.entry(i)!);
    return out;
  }

  remove(player: string): boolean {
    for (const b of this.windows.values()) b.remove(player);
    return this.all.remove(player);
  }

  around(player: string, n: number, period: Period = 'all'): Entry[] {
    if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be a non-negative integer');
    const board = this.board(period);
    const rec = board?.recs.get(player);
    if (!board || !rec) return [];
    const idx = board.order.indexOf(rec);
    const out: Entry[] = [];
    const last = Math.min(board.order.count - 1, idx + n);
    for (let i = Math.max(0, idx - n); i <= last; i++) out.push(board.entry(i)!);
    return out;
  }

  private windowKey(period: 'day' | 'week', t: number): string {
    return period === 'day' ? `day:${Math.floor(t / DAY_MS)}` : `week:${Math.floor((t + MONDAY_SHIFT_MS) / WEEK_MS)}`;
  }

  private board(period: Period): Board | undefined {
    if (period === 'all') return this.all;
    return this.windows.get(this.windowKey(period, this.now()));
  }

  // Only the current windows are ever queried, so older ones can go.
  private dropOldWindows(t: number): void {
    const keep = new Set([this.windowKey('day', t), this.windowKey('week', t)]);
    for (const key of this.windows.keys()) if (!keep.has(key)) this.windows.delete(key);
  }
}
