// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Level = 'debug' | 'info' | 'warn' | 'error';
export type Fields = Record<string, unknown>;

export const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
export const REDACTED = '[REDACTED]';

export interface LoggerOptions {
  sink: (line: string) => void;
  level?: Level; // default 'info'
  now?: () => number; // default Date.now
  redact?: string[]; // L2
  sampleRate?: number; // L3, applies to debug and info
  random?: () => number; // L3
}

export interface Logger {
  debug(msg: string, fields?: Fields): void;
  info(msg: string, fields?: Fields): void;
  warn(msg: string, fields?: Fields): void;
  error(msg: string, fields?: Fields): void;
  setLevel(level: Level): void;
  isLevelEnabled(level: Level): boolean;
  child(bindings: Fields): Logger; // L2
}

export function createLogger(opts: LoggerOptions): Logger {
  throw new Error('TODO');
}

// ---------- L3 ----------

export function runWithContext<T>(ctx: Fields, fn: () => T): T {
  throw new Error('TODO');
}

export function getContext(): Fields {
  throw new Error('TODO');
}

export interface BatchTransportOptions {
  write: (lines: string[]) => Promise<void>;
  maxBatch?: number; // default 100
  flushIntervalMs?: number; // default 1000
  onError?: (err: unknown, lines: string[]) => void;
}

export class BatchTransport {
  constructor(opts: BatchTransportOptions) {
    throw new Error('TODO: implement BatchTransport');
  }

  readonly sink = (line: string): void => {
    throw new Error('TODO');
  };

  async flush(): Promise<void> {
    throw new Error('TODO');
  }

  async close(): Promise<void> {
    throw new Error('TODO');
  }

  stats(): { written: number; failed: number; dropped: number } {
    throw new Error('TODO');
  }
}
