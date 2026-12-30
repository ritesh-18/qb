// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// Layout: [ 41 bits: ms since epoch ][ 10 bits: worker id ][ 12 bits: sequence ]
export const WORKER_BITS = 10n;
export const SEQUENCE_BITS = 12n;
export const MAX_WORKER_ID = 1023;
export const MAX_SEQUENCE = 4095;
export const DEFAULT_EPOCH = 1_704_067_200_000; // 2024-01-01T00:00:00Z

// L2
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
  constructor(options: SnowflakeOptions) {
    throw new Error('TODO: implement Snowflake');
  }

  nextId(): bigint {
    throw new Error('TODO');
  }

  // L3
  parse(id: bigint): IdParts {
    throw new Error('TODO');
  }
}

// L3
export function parseId(id: bigint, epoch: number = DEFAULT_EPOCH): IdParts {
  throw new Error('TODO');
}

export function toBase62(n: bigint): string {
  throw new Error('TODO');
}

export function fromBase62(s: string): bigint {
  throw new Error('TODO');
}
