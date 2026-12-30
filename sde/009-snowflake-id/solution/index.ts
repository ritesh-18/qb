// Layout (63 bits used, so ids stay positive in a signed 64-bit column):
//   [ 41 bits: ms since epoch ][ 10 bits: worker id ][ 12 bits: sequence ]
export const WORKER_BITS = 10n;
export const SEQUENCE_BITS = 12n;
export const MAX_WORKER_ID = 1023;
export const MAX_SEQUENCE = 4095;
export const DEFAULT_EPOCH = 1_704_067_200_000; // 2024-01-01T00:00:00Z
const MAX_TIMESTAMP = 2 ** 41 - 1;

export class ClockMovedBackwardsError extends Error {
  constructor(public readonly driftMs: number) {
    super(`clock moved backwards by ${driftMs}ms`);
    this.name = 'ClockMovedBackwardsError';
  }
}

export interface SnowflakeOptions {
  workerId: number;
  now?: () => number;
  onClockBackwards?: 'throw' | 'wait'; // L2, default 'throw'
  maxWaitMs?: number; // L2, default 10
  epoch?: number; // L3, default DEFAULT_EPOCH
}

export interface IdParts {
  timestamp: number; // unix ms
  workerId: number;
  sequence: number;
}

export class Snowflake {
  private readonly workerId: number;
  private readonly now: () => number;
  private readonly onBackwards: 'throw' | 'wait';
  private readonly maxWaitMs: number;
  private readonly epoch: number;
  private lastTs = -1;
  private sequence = 0;

  constructor(options: SnowflakeOptions) {
    const { workerId } = options;
    if (!Number.isInteger(workerId) || workerId < 0 || workerId > MAX_WORKER_ID) {
      throw new RangeError(`workerId must be an integer in [0, ${MAX_WORKER_ID}]`);
    }
    this.workerId = workerId;
    this.now = options.now ?? Date.now;
    this.onBackwards = options.onClockBackwards ?? 'throw';
    this.maxWaitMs = options.maxWaitMs ?? 10;
    this.epoch = options.epoch ?? DEFAULT_EPOCH;
  }

  nextId(): bigint {
    let ts = this.now();

    if (ts < this.lastTs) {
      const drift = this.lastTs - ts;
      if (this.onBackwards === 'throw' || drift > this.maxWaitMs) throw new ClockMovedBackwardsError(drift);
      // Small drift: spin until the clock catches up with the last timestamp we issued.
      while (ts < this.lastTs) ts = this.now();
    }

    if (ts === this.lastTs) {
      this.sequence++;
      if (this.sequence > MAX_SEQUENCE) {
        // 4096 ids already issued this millisecond: wait for the next one.
        while (ts <= this.lastTs) ts = this.now();
        this.sequence = 0;
      }
    } else {
      this.sequence = 0;
    }

    const offset = ts - this.epoch;
    if (offset < 0) throw new RangeError('clock is before the epoch');
    if (offset > MAX_TIMESTAMP) throw new RangeError('timestamp no longer fits in 41 bits');
    this.lastTs = ts;

    return (
      (BigInt(offset) << (WORKER_BITS + SEQUENCE_BITS)) |
      (BigInt(this.workerId) << SEQUENCE_BITS) |
      BigInt(this.sequence)
    );
  }

  parse(id: bigint): IdParts {
    return parseId(id, this.epoch);
  }
}

export function parseId(id: bigint, epoch: number = DEFAULT_EPOCH): IdParts {
  if (id < 0n) throw new RangeError('id must be non-negative');
  return {
    timestamp: Number(id >> (WORKER_BITS + SEQUENCE_BITS)) + epoch,
    workerId: Number((id >> SEQUENCE_BITS) & BigInt(MAX_WORKER_ID)),
    sequence: Number(id & BigInt(MAX_SEQUENCE)),
  };
}

// '0' < 'A' < 'a' in ASCII, so equal-length codes sort the same way as the numbers.
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export function toBase62(n: bigint): string {
  if (n < 0n) throw new RangeError('n must be non-negative');
  if (n === 0n) return '0';
  let out = '';
  while (n > 0n) {
    out = ALPHABET[Number(n % 62n)] + out;
    n /= 62n;
  }
  return out;
}

export function fromBase62(s: string): bigint {
  if (s.length === 0) throw new RangeError('empty base62 string');
  let n = 0n;
  for (const ch of s) {
    const d = ALPHABET.indexOf(ch);
    if (d < 0) throw new RangeError(`invalid base62 character: ${ch}`);
    n = n * 62n + BigInt(d);
  }
  return n;
}
