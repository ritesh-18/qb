import { ChunkDecoder } from './decoder';
import { SSEParser } from './parser';
import { DONE_SENTINEL, StreamServerError, parseDelta, parseServerError } from './tokens';

export type ConnectFn = (lastEventId: string | undefined) => AsyncIterable<Uint8Array>;

export interface StreamOptions {
  /** Opens the HTTP stream. Receives the Last-Event-ID to resume from after a drop. */
  connect: ConnectFn;
  /** Waits before reconnecting. Injected so tests don't really wait. */
  sleep?: (ms: number) => Promise<void>;
  /** Delay used until the server sends its own `retry:` value. */
  defaultRetryMs?: number;
  maxReconnects?: number;
}

export class StreamGaveUpError extends Error {
  constructor(attempts: number, cause: unknown) {
    super(`stream ended before ${DONE_SENTINEL} after ${attempts} reconnect(s): ${String(cause)}`);
    this.name = 'StreamGaveUpError';
  }
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Streams text tokens from the model server. Reconnects (resuming from the last
 * event id) when the connection drops before [DONE].
 */
export async function* streamTokens(options: StreamOptions): AsyncGenerator<string> {
  const sleep = options.sleep ?? realSleep;
  const maxReconnects = options.maxReconnects ?? 3;
  let retryMs = options.defaultRetryMs ?? 3000;
  let lastEventId: string | undefined;
  let reconnects = 0;

  while (true) {
    const parser = new SSEParser();
    const decoder = new ChunkDecoder();
    let finished = false;
    let failure: unknown = 'connection closed';

    try {
      for await (const chunk of options.connect(lastEventId)) {
        for (const event of parser.feed(decoder.decode(chunk))) {
          if (event.id !== undefined) lastEventId = event.id;
          if (event.event === 'error') throw parseServerError(event.data);
          if (event.data === DONE_SENTINEL) {
            finished = true;
            break;
          }
          const token = parseDelta(event.data);
          if (token) yield token;
        }
        if (parser.retryMs !== undefined) retryMs = parser.retryMs;
        if (finished) break;
      }
    } catch (err) {
      if (err instanceof StreamServerError) throw err;
      failure = err;
    }

    if (finished) return;
    reconnects++;
    if (reconnects > maxReconnects) throw new StreamGaveUpError(reconnects - 1, failure);
    await sleep(retryMs);
  }
}
