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
  applied: number; // log entries replayed
  truncatedChars: number; // L2: characters cut off the end of the log because they were torn or corrupt
}

export class CorruptSnapshotError extends Error {
  constructor(message = 'snapshot is corrupt') {
    super(message);
    this.name = 'CorruptSnapshotError';
  }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** Standard CRC-32 (IEEE, as used by zip and Ethernet) over the UTF-8 bytes of `s`. */
export function crc32(s: string): number {
  let c = 0xffffffff;
  for (const byte of Buffer.from(s, 'utf8')) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

type Entry = { op: 'set'; k: string; v: string } | { op: 'del'; k: string };

// One entry per line: "<crc32 as 8 hex chars> <json>\n". JSON escapes newlines inside values.
function encode(payload: string): string {
  return `${crc32(payload).toString(16).padStart(8, '0')} ${payload}\n`;
}

function decode(line: string): string | null {
  if (line.length < 10 || line[8] !== ' ') return null;
  const payload = line.slice(9);
  const want = Number.parseInt(line.slice(0, 8), 16);
  return crc32(payload) === want ? payload : null;
}

function parseEntry(payload: string): Entry | null {
  try {
    const e = JSON.parse(payload) as Entry;
    if (e && e.op === 'set' && typeof e.k === 'string' && typeof e.v === 'string') return e;
    if (e && e.op === 'del' && typeof e.k === 'string') return e;
    return null;
  } catch {
    return null;
  }
}

export class WalKV {
  private readonly data = new Map<string, string>();
  private readonly log: LogFile;
  private readonly snapshotFile?: LogFile;
  private readonly compactEvery?: number;
  private entriesSinceCheckpoint = 0;
  readonly recovery: RecoveryInfo;

  constructor(opts: WalKVOptions) {
    this.log = opts.log;
    this.snapshotFile = opts.snapshot;
    this.compactEvery = opts.compactEvery;
    if (this.snapshotFile) this.loadSnapshot(this.snapshotFile);
    this.recovery = this.replay();
    this.entriesSinceCheckpoint = this.recovery.applied;
  }

  get size(): number {
    return this.data.size;
  }

  get(key: string): string | undefined {
    return this.data.get(key);
  }

  set(key: string, value: string): void {
    this.appendEntry({ op: 'set', k: key, v: value }); // log first, then apply
    this.data.set(key, value);
    this.maybeCompact();
  }

  delete(key: string): boolean {
    if (!this.data.has(key)) return false;
    this.appendEntry({ op: 'del', k: key });
    this.data.delete(key);
    this.maybeCompact();
    return true;
  }

  /** Writes the full state to the snapshot file, then empties the log. */
  checkpoint(): void {
    if (!this.snapshotFile) throw new Error('checkpoint needs a snapshot file');
    // Order matters: if we crash after the snapshot write but before truncating,
    // replaying the old log on top of the snapshot gives the same state (set/del are idempotent).
    this.snapshotFile.write(encode(JSON.stringify([...this.data])));
    this.log.write('');
    this.entriesSinceCheckpoint = 0;
  }

  // ---- internals ----

  private appendEntry(e: Entry): void {
    this.log.append(encode(JSON.stringify(e)));
    this.entriesSinceCheckpoint++;
  }

  private maybeCompact(): void {
    if (this.compactEvery !== undefined && this.snapshotFile && this.entriesSinceCheckpoint >= this.compactEvery) {
      this.checkpoint();
    }
  }

  private loadSnapshot(file: LogFile): void {
    const raw = file.read();
    if (raw === '') return;
    const payload = raw.endsWith('\n') ? decode(raw.slice(0, -1)) : null;
    let pairs: unknown;
    try {
      pairs = payload === null ? null : JSON.parse(payload);
    } catch {
      pairs = null;
    }
    if (!Array.isArray(pairs)) throw new CorruptSnapshotError();
    for (const [k, v] of pairs as [string, string][]) this.data.set(k, v);
  }

  /** Replays complete, valid entries; stops at the first torn or corrupt one and cuts the log there. */
  private replay(): RecoveryInfo {
    const raw = this.log.read();
    let pos = 0;
    let applied = 0;
    while (pos < raw.length) {
      const nl = raw.indexOf('\n', pos);
      if (nl === -1) break; // torn tail: no newline, the write never finished
      const payload = decode(raw.slice(pos, nl));
      const entry = payload === null ? null : parseEntry(payload);
      if (!entry) break;
      if (entry.op === 'set') this.data.set(entry.k, entry.v);
      else this.data.delete(entry.k);
      applied++;
      pos = nl + 1;
    }
    const truncatedChars = raw.length - pos;
    if (truncatedChars > 0) this.log.write(raw.slice(0, pos)); // don't append after garbage
    return { applied, truncatedChars };
  }
}
