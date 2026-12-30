// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** A file abstraction so tests can simulate disks and crashes in memory. */
export interface LogFile {
  read(): string;
  append(data: string): void;
  /** Replaces the whole content atomically (like write-to-temp + rename). */
  write(data: string): void;
}

export interface WalKVOptions {
  log: LogFile;
  snapshot?: LogFile; // L3
  compactEvery?: number; // L3
}

export interface RecoveryInfo {
  applied: number; // log entries replayed when the store was opened
  truncatedChars: number; // L2: characters cut off the end of the log (torn or corrupt)
}

// L3
export class CorruptSnapshotError extends Error {
  constructor(message = 'snapshot is corrupt') {
    super(message);
    this.name = 'CorruptSnapshotError';
  }
}

// L2: standard CRC-32 over the UTF-8 bytes of s
export function crc32(s: string): number {
  throw new Error('TODO');
}

export class WalKV {
  constructor(opts: WalKVOptions) {
    throw new Error('TODO: implement WalKV');
  }

  get recovery(): RecoveryInfo {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  get(key: string): string | undefined {
    throw new Error('TODO');
  }

  set(key: string, value: string): void {
    throw new Error('TODO');
  }

  delete(key: string): boolean {
    throw new Error('TODO');
  }

  // L3
  checkpoint(): void {
    throw new Error('TODO');
  }
}
