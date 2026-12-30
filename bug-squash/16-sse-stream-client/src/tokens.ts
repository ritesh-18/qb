// The model server sends one JSON payload per event, OpenAI-style:
//   data: {"choices":[{"delta":{"content":"Namaste"}}]}
// and ends the stream with:
//   data: [DONE]

export const DONE_SENTINEL = '[DONE]';

interface DeltaPayload {
  choices?: Array<{ delta?: { content?: string } }>;
}

/** Thrown when the server sends `event: error`. This is not retried. */
export class StreamServerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StreamServerError';
  }
}

/** Returns the text token carried by one event's data ('' when there is none). */
export function parseDelta(data: string): string {
  const payload = JSON.parse(data) as DeltaPayload;
  return payload.choices?.[0]?.delta?.content ?? '';
}

export function parseServerError(data: string): StreamServerError {
  try {
    const body = JSON.parse(data) as { message?: string };
    return new StreamServerError(body.message ?? 'unknown server error');
  } catch {
    return new StreamServerError(data);
  }
}

/** Convenience: drain a token stream into one string. */
export async function collectText(tokens: AsyncIterable<string>): Promise<string> {
  let text = '';
  for await (const token of tokens) text += token;
  return text;
}
