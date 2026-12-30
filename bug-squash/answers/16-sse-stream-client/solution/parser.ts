// Incremental parser for the text/event-stream format (server-sent events).
// Bytes arrive in arbitrary chunks, so a line (or a whole event) can be split
// across two or more calls to feed().

export interface SSEEvent {
  /** Value of the `event:` field, or 'message' when the server sent none. */
  event: string;
  /** All `data:` lines of the event, joined with '\n'. */
  data: string;
  /** Last event id seen on this connection, if any. */
  id?: string;
}

export class SSEParser {
  private buffer = '';
  private dataLines: string[] = [];
  private eventType = '';
  private lastEventId: string | undefined;

  /** Reconnection delay in milliseconds, as last sent by the server in a `retry:` field. */
  retryMs: number | undefined;

  /** Feeds a decoded chunk of text and returns every event completed by it. */
  feed(text: string): SSEEvent[] {
    this.buffer += text;
    const lines = this.buffer.split('\n');
    // The last piece has no newline after it yet: keep it for the next chunk.
    this.buffer = lines.pop() ?? '';

    const events: SSEEvent[] = [];
    for (const raw of lines) {
      const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
      const event = this.processLine(line);
      if (event) events.push(event);
    }
    return events;
  }

  private processLine(line: string): SSEEvent | null {
    if (line === '') return this.dispatch();
    if (line.startsWith(':')) return null; // comment / keep-alive

    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    switch (field) {
      case 'data':
        this.dataLines.push(value);
        break;
      case 'event':
        this.eventType = value;
        break;
      case 'id':
        if (!value.includes('\0')) this.lastEventId = value;
        break;
      case 'retry':
        if (/^\d+$/.test(value)) this.retryMs = Number(value);
        break;
      default:
        // Unknown fields are ignored, as the spec says.
        break;
    }
    return null;
  }

  private dispatch(): SSEEvent | null {
    if (this.dataLines.length === 0) {
      this.eventType = '';
      return null;
    }
    const event: SSEEvent = {
      event: this.eventType || 'message',
      data: this.dataLines.join('\n'),
      id: this.lastEventId,
    };
    this.dataLines = [];
    this.eventType = '';
    return event;
  }
}
