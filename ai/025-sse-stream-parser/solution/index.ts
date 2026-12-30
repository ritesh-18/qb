export type SSEEvent = { type: string; data: string; id: string | null };
export type ParserOptions = { onDone?: () => void };

export class SSEParser {
  private buf = '';
  private decoder = new TextDecoder();
  private started = false; // for stripping a BOM at the very start
  private dataLines: string[] = [];
  private hasData = false;
  private eventType = '';
  private _lastEventId: string | null = null;
  private _retry: number | null = null;
  private _done = false;

  constructor(
    private readonly onEvent: (e: SSEEvent) => void,
    private readonly opts: ParserOptions = {},
  ) {}

  get lastEventId(): string | null {
    return this._lastEventId;
  }

  get retry(): number | null {
    return this._retry;
  }

  get done(): boolean {
    return this._done;
  }

  push(chunk: string | Uint8Array): void {
    if (this._done) return;
    // stream: true keeps a multi-byte character split across chunks in the decoder.
    let text = typeof chunk === 'string' ? chunk : this.decoder.decode(chunk, { stream: true });
    if (!this.started && text.length > 0) {
      this.started = true;
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    }
    this.buf += text;
    this.drain(false);
  }

  /** End of stream: process a final line ending in a lone CR; discard an unfinished event. */
  end(): void {
    if (!this._done) {
      this.buf += this.decoder.decode();
      this.drain(true);
    }
    this.resetConnection();
  }

  /** Forget half-received data, keep lastEventId and retry (used on reconnect). */
  resetConnection(): void {
    this.buf = '';
    this.decoder = new TextDecoder();
    this.started = false;
    this.dataLines = [];
    this.hasData = false;
    this.eventType = '';
  }

  private drain(atEnd: boolean): void {
    for (;;) {
      if (this._done) return;
      const lf = this.buf.indexOf('\n');
      const cr = this.buf.indexOf('\r');
      let idx: number;
      if (lf === -1) idx = cr;
      else if (cr === -1) idx = lf;
      else idx = Math.min(lf, cr);
      if (idx === -1) return;
      let next = idx + 1;
      if (this.buf[idx] === '\r') {
        // A CR at the end of the buffer may be the first half of CRLF; wait for more.
        if (idx === this.buf.length - 1 && !atEnd) return;
        if (this.buf[idx + 1] === '\n') next = idx + 2;
      }
      const line = this.buf.slice(0, idx);
      this.buf = this.buf.slice(next);
      this.line(line);
    }
  }

  private line(line: string): void {
    if (line === '') return this.dispatch();
    if (line.startsWith(':')) return; // comment, often used as a keep-alive
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    switch (field) {
      case 'data':
        this.dataLines.push(value);
        this.hasData = true;
        break;
      case 'event':
        this.eventType = value;
        break;
      case 'id':
        if (!value.includes('\u0000')) this._lastEventId = value;
        break;
      case 'retry':
        if (/^\d+$/.test(value)) this._retry = Number(value);
        break;
      // unknown fields are ignored
    }
  }

  private dispatch(): void {
    const type = this.eventType || 'message';
    const data = this.dataLines.join('\n');
    const hasData = this.hasData;
    this.dataLines = [];
    this.hasData = false;
    this.eventType = '';
    if (!hasData) return;
    if (data === '[DONE]') {
      this._done = true;
      this.opts.onDone?.();
      return;
    }
    this.onEvent({ type, data, id: this._lastEventId });
  }
}

// ---------- L3 ----------

export type Connect = (lastEventId: string | null) => AsyncIterable<string | Uint8Array>;
export type ClientOptions = {
  connect: Connect;
  onEvent: (e: SSEEvent) => void;
  sleep: (ms: number) => Promise<void>;
  maxRetries?: number;
  defaultRetryMs?: number;
};
export type RunResult = { events: number; reconnects: number };

export class SSEClient {
  constructor(private readonly opts: ClientOptions) {}

  async run(): Promise<RunResult> {
    const maxRetries = this.opts.maxRetries ?? 3;
    let events = 0;
    let reconnects = 0;
    let failures = 0; // consecutive connections that delivered no event
    let gotEvent = false;
    const parser = new SSEParser((e) => {
      events++;
      gotEvent = true;
      this.opts.onEvent(e);
    });

    for (;;) {
      gotEvent = false;
      try {
        for await (const chunk of this.opts.connect(parser.lastEventId)) {
          parser.push(chunk);
          if (parser.done) break;
        }
      } catch {
        // a dropped connection is handled the same as an early close
      }
      if (parser.done) return { events, reconnects };
      parser.resetConnection();
      failures = gotEvent ? 1 : failures + 1;
      if (failures > maxRetries) throw new Error(`gave up after ${maxRetries} retries`);
      await this.opts.sleep(parser.retry ?? this.opts.defaultRetryMs ?? 1000);
      reconnects++;
    }
  }
}
