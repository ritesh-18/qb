import { AsyncLocalStorage } from 'node:async_hooks';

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

interface Shared {
  level: Level;
  readonly sink: (line: string) => void;
  readonly now: () => number;
  readonly redact: Set<string>;
  readonly sampleRate: number;
  readonly random: () => number;
}

function checkLevel(level: string): asserts level is Level {
  if (!(level in LEVELS)) throw new RangeError(`unknown level: ${level}`);
}

// ---------- L3: correlation context ----------

const storage = new AsyncLocalStorage<Fields>();

export function runWithContext<T>(ctx: Fields, fn: () => T): T {
  // Nested calls see the outer context plus their own keys.
  return storage.run({ ...(storage.getStore() ?? {}), ...ctx }, fn);
}

export function getContext(): Fields {
  return { ...(storage.getStore() ?? {}) };
}

// ---------- serialisation ----------

function sanitize(value: unknown, redact: Set<string>, seen: WeakSet<object>): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (typeof value === 'bigint') return value.toString();
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  let out: unknown;
  if (Array.isArray(value)) {
    out = value.map((v) => sanitize(v, redact, seen));
  } else {
    const obj: Fields = {};
    for (const [k, v] of Object.entries(value)) {
      obj[k] = redact.has(k.toLowerCase()) ? REDACTED : sanitize(v, redact, seen);
    }
    out = obj;
  }
  seen.delete(value); // only true cycles are circular; shared references are fine
  return out;
}

class LoggerImpl implements Logger {
  constructor(
    private readonly shared: Shared,
    private readonly bindings: Fields,
  ) {}

  debug(msg: string, fields?: Fields): void {
    this.write('debug', msg, fields);
  }
  info(msg: string, fields?: Fields): void {
    this.write('info', msg, fields);
  }
  warn(msg: string, fields?: Fields): void {
    this.write('warn', msg, fields);
  }
  error(msg: string, fields?: Fields): void {
    this.write('error', msg, fields);
  }

  setLevel(level: Level): void {
    checkLevel(level);
    this.shared.level = level;
  }

  isLevelEnabled(level: Level): boolean {
    checkLevel(level);
    return LEVELS[level] >= LEVELS[this.shared.level];
  }

  child(bindings: Fields): Logger {
    return new LoggerImpl(this.shared, { ...this.bindings, ...bindings });
  }

  private write(level: Level, msg: string, fields?: Fields): void {
    if (!this.isLevelEnabled(level)) return;
    // Sample only low-severity logs; warnings and errors are always kept.
    if (LEVELS[level] < LEVELS.warn && this.shared.sampleRate < 1 && this.shared.random() >= this.shared.sampleRate) return;

    const record: Fields = { level, time: this.shared.now(), msg };
    const merged = { ...this.bindings, ...(storage.getStore() ?? {}), ...(fields ?? {}) };
    const clean = sanitize(merged, this.shared.redact, new WeakSet()) as Fields;
    for (const [k, v] of Object.entries(clean)) {
      if (!(k in record)) record[k] = v; // core keys can't be overwritten
    }
    this.shared.sink(JSON.stringify(record));
  }
}

export function createLogger(opts: LoggerOptions): Logger {
  const level = opts.level ?? 'info';
  checkLevel(level);
  const sampleRate = opts.sampleRate ?? 1;
  if (!(sampleRate >= 0 && sampleRate <= 1)) throw new RangeError('sampleRate must be between 0 and 1');
  return new LoggerImpl(
    {
      level,
      sink: opts.sink,
      now: opts.now ?? Date.now,
      redact: new Set((opts.redact ?? []).map((k) => k.toLowerCase())),
      sampleRate,
      random: opts.random ?? Math.random,
    },
    {},
  );
}

// ---------- L3: batching transport ----------

export interface BatchTransportOptions {
  write: (lines: string[]) => Promise<void>;
  maxBatch?: number; // default 100
  flushIntervalMs?: number; // default 1000
  onError?: (err: unknown, lines: string[]) => void;
}

export class BatchTransport {
  private buffer: string[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly inFlight = new Set<Promise<void>>();
  private closed = false;
  private written = 0;
  private failed = 0;
  private dropped = 0;
  private readonly maxBatch: number;
  private readonly flushIntervalMs: number;

  constructor(private readonly opts: BatchTransportOptions) {
    this.maxBatch = opts.maxBatch ?? 100;
    this.flushIntervalMs = opts.flushIntervalMs ?? 1000;
    if (!Number.isInteger(this.maxBatch) || this.maxBatch < 1) throw new RangeError('maxBatch must be >= 1');
  }

  /** Arrow function so it can be passed straight to createLogger({ sink }). */
  readonly sink = (line: string): void => {
    if (this.closed) {
      this.dropped++;
      return;
    }
    this.buffer.push(line);
    if (this.buffer.length >= this.maxBatch) {
      this.drain();
    } else if (!this.timer) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.drain();
      }, this.flushIntervalMs);
    }
  };

  private drain(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    while (this.buffer.length > 0) {
      const batch = this.buffer.splice(0, this.maxBatch);
      const p = this.opts
        .write(batch)
        .then(
          () => {
            this.written += batch.length;
          },
          (err: unknown) => {
            this.failed += batch.length;
            this.opts.onError?.(err, batch);
          },
        )
        .finally(() => this.inFlight.delete(p));
      this.inFlight.add(p);
    }
  }

  async flush(): Promise<void> {
    this.drain();
    await Promise.all([...this.inFlight]);
  }

  async close(): Promise<void> {
    this.closed = true;
    await this.flush();
  }

  stats(): { written: number; failed: number; dropped: number } {
    return { written: this.written, failed: this.failed, dropped: this.dropped };
  }
}
