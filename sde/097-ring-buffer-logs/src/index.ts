// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type OverflowPolicy = 'overwrite' | 'reject' | 'throw'; // L2 ('overwrite' is the L1 default)

// L2
export class BufferFullError extends Error {
  constructor(capacity: number) {
    super(`buffer full (capacity ${capacity})`);
    this.name = 'BufferFullError';
  }
}

export class RingBuffer<T> {
  constructor(capacity: number, options?: { policy?: OverflowPolicy }) {
    throw new Error('TODO: implement RingBuffer');
  }

  get capacity(): number {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  get isFull(): boolean {
    throw new Error('TODO');
  }

  push(item: T): boolean {
    throw new Error('TODO');
  }

  shift(): T | undefined {
    throw new Error('TODO');
  }

  toArray(): T[] {
    throw new Error('TODO');
  }

  // L2
  get dropped(): number {
    throw new Error('TODO');
  }

  tail(n: number): T[] {
    throw new Error('TODO');
  }

  [Symbol.iterator](): Iterator<T> {
    throw new Error('TODO');
  }
}

// L3
export interface LogEntry {
  seq: number;
  producer: string;
  producerSeq: number;
  message: string;
}

export class SequenceGapError extends Error {
  constructor(
    readonly producer: string,
    readonly expected: number,
    readonly got: number,
  ) {
    super(`sequence gap for ${producer}: expected ${expected}, got ${got}`);
    this.name = 'SequenceGapError';
  }
}

export interface ReadResult {
  entries: LogEntry[];
  missed: number;
}

export interface LogReader {
  poll(max?: number): ReadResult;
  readonly lag: number;
}

export class LogBuffer {
  constructor(capacity: number) {
    throw new Error('TODO: implement LogBuffer');
  }

  get lastSeq(): number {
    throw new Error('TODO');
  }

  get oldestSeq(): number {
    throw new Error('TODO');
  }

  append(producer: string, producerSeq: number, message: string): LogEntry | null {
    throw new Error('TODO');
  }

  reader(start: 'earliest' | 'latest' = 'earliest'): LogReader {
    throw new Error('TODO');
  }
}
