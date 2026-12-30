export class TimeoutError extends Error {
  constructor(
    public readonly event: string,
    public readonly timeoutMs: number,
  ) {
    super(`Timed out after ${timeoutMs} ms waiting for "${event}"`);
    this.name = 'TimeoutError';
  }
}

/** Turns anything thrown into a readable one-line message for logs. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}
