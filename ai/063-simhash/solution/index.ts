// Reference solution: SimHash near-duplicate detection with 64-bit bigints.

const MASK64 = (1n << 64n) - 1n;
const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;

// ---------- L1 ----------

/** FNV-1a 64-bit over the UTF-8 bytes of s. */
export function fnv1a64(s: string): bigint {
  let h = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(s)) {
    h ^= BigInt(byte);
    h = (h * FNV_PRIME) & MASK64;
  }
  return h;
}

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

export function simhash(text: string): bigint {
  const counts = new Map<string, number>();
  for (const t of tokenize(text)) counts.set(t, (counts.get(t) ?? 0) + 1);
  if (counts.size === 0) return 0n;

  const v = new Array<number>(64).fill(0);
  for (const [token, weight] of counts) {
    const h = fnv1a64(token);
    for (let i = 0; i < 64; i++) {
      v[i]! += (h >> BigInt(i)) & 1n ? weight : -weight;
    }
  }
  let out = 0n;
  for (let i = 0; i < 64; i++) if (v[i]! > 0) out |= 1n << BigInt(i);
  return out;
}

// ---------- L2 ----------

function check64(x: bigint): void {
  if (x < 0n || x > MASK64) throw new RangeError('hash must be an unsigned 64-bit bigint');
}

export function hammingDistance(a: bigint, b: bigint): number {
  check64(a);
  check64(b);
  let x = a ^ b;
  let n = 0;
  while (x) {
    x &= x - 1n; // clears the lowest set bit
    n++;
  }
  return n;
}

export function isNearDuplicate(a: bigint, b: bigint, maxDistance = 3): boolean {
  return hammingDistance(a, b) <= maxDistance;
}

// ---------- L3 ----------

export type Match = { id: string; distance: number };

export class SimHashIndex {
  readonly maxDistance: number;
  readonly blocks: number;
  private readonly ranges: Array<{ shift: bigint; mask: bigint }> = [];
  private readonly tables: Array<Map<bigint, Set<string>>> = [];
  private readonly hashes = new Map<string, bigint>();
  private _lastCandidates = 0;

  constructor(maxDistance = 3, blocks = maxDistance + 1) {
    if (!Number.isInteger(maxDistance) || maxDistance < 0 || maxDistance > 63) {
      throw new RangeError('maxDistance must be an integer in 0..63');
    }
    if (!Number.isInteger(blocks) || blocks <= maxDistance || blocks > 64) {
      throw new RangeError('blocks must be an integer in (maxDistance, 64]');
    }
    this.maxDistance = maxDistance;
    this.blocks = blocks;
    // Split 64 bits into `blocks` contiguous ranges; the first (64 % blocks) get one extra bit.
    const base = Math.floor(64 / blocks);
    const extra = 64 % blocks;
    let shift = 0;
    for (let i = 0; i < blocks; i++) {
      const width = base + (i < extra ? 1 : 0);
      this.ranges.push({ shift: BigInt(shift), mask: (1n << BigInt(width)) - 1n });
      this.tables.push(new Map());
      shift += width;
    }
  }

  get size(): number {
    return this.hashes.size;
  }

  /** Distinct candidates whose distance was computed by the last query. */
  get lastQueryCandidates(): number {
    return this._lastCandidates;
  }

  private blockValues(hash: bigint): bigint[] {
    return this.ranges.map(({ shift, mask }) => (hash >> shift) & mask);
  }

  add(id: string, hash: bigint): void {
    check64(hash);
    if (this.hashes.has(id)) throw new Error(`duplicate id: ${id}`);
    this.hashes.set(id, hash);
    this.blockValues(hash).forEach((value, i) => {
      const table = this.tables[i]!;
      let bucket = table.get(value);
      if (!bucket) table.set(value, (bucket = new Set()));
      bucket.add(id);
    });
  }

  query(hash: bigint): Match[] {
    check64(hash);
    // Pigeonhole: if at most k bits differ and there are > k blocks, some block matches exactly.
    const candidates = new Set<string>();
    this.blockValues(hash).forEach((value, i) => {
      for (const id of this.tables[i]!.get(value) ?? []) candidates.add(id);
    });
    this._lastCandidates = candidates.size;
    const out: Match[] = [];
    for (const id of candidates) {
      const distance = hammingDistance(hash, this.hashes.get(id)!);
      if (distance <= this.maxDistance) out.push({ id, distance });
    }
    return out.sort((a, b) => a.distance - b.distance || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
}
