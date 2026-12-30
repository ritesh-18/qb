import type { ConnectFn } from '../src/index';

const encoder = new TextEncoder();

export type Script = Array<string | Uint8Array | Error>;

/**
 * A fake server. Each connection plays the next script in the list (the last
 * script repeats). Strings are sent as UTF-8 chunks; an Error drops the connection.
 */
export function fakeServer(...scripts: Script[]) {
  const calls: Array<string | undefined> = [];
  /** How many connections the client closed before the server finished sending. */
  const state = { closedByClient: 0 };
  const connect: ConnectFn = (lastEventId) => {
    calls.push(lastEventId);
    const script = scripts[Math.min(calls.length - 1, scripts.length - 1)] ?? [];
    return (async function* () {
      let sentAll = false;
      try {
        for (const part of script) {
          await Promise.resolve();
          if (part instanceof Error) throw part;
          yield typeof part === 'string' ? encoder.encode(part) : part;
        }
        sentAll = true;
      } finally {
        if (!sentAll) state.closedByClient++;
      }
    })();
  };
  return { connect, calls, state };
}

export function delta(content: string): string {
  return `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;
}

export async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of iterable) out.push(item);
  return out;
}

/** Splits a string's UTF-8 bytes into chunks of `size` bytes. */
export function byteChunks(text: string, size: number): Uint8Array[] {
  const bytes = encoder.encode(text);
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += size) chunks.push(bytes.slice(i, i + size));
  return chunks;
}
