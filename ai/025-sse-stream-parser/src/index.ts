// Write your solution here. Keep exported names and signatures.

export type SSEEvent = { type: string; data: string; id: string | null };
export type ParserOptions = { onDone?: () => void }; // L2

export class SSEParser {
  constructor(onEvent: (e: SSEEvent) => void, opts: ParserOptions = {}) {
    throw new Error('TODO: implement SSEParser');
  }

  // L3
  get lastEventId(): string | null {
    throw new Error('TODO');
  }

  // L3
  get retry(): number | null {
    throw new Error('TODO');
  }

  // L2
  get done(): boolean {
    throw new Error('TODO');
  }

  // L1 (strings); L2 (Uint8Array, any chunk boundary)
  push(chunk: string | Uint8Array): void {
    throw new Error('TODO');
  }

  end(): void {
    throw new Error('TODO');
  }

  // L3
  resetConnection(): void {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export type Connect = (lastEventId: string | null) => AsyncIterable<string | Uint8Array>;
export type ClientOptions = {
  connect: Connect;
  onEvent: (e: SSEEvent) => void;
  sleep: (ms: number) => Promise<void>;
  maxRetries?: number; // default 3
  defaultRetryMs?: number; // default 1000
};
export type RunResult = { events: number; reconnects: number };

export class SSEClient {
  constructor(opts: ClientOptions) {
    throw new Error('TODO: implement SSEClient');
  }

  async run(): Promise<RunResult> {
    throw new Error('TODO');
  }
}
