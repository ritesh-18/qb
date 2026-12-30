// Turns raw network chunks (bytes) into text.
// A multi-byte UTF-8 character (Hindi, emoji, ...) can be split across two chunks.

export class ChunkDecoder {
  private readonly decoder = new TextDecoder('utf-8');

  decode(chunk: Uint8Array): string {
    return this.decoder.decode(chunk, { stream: true });
  }

  /** Call once when the stream ends, to flush any bytes still held back. */
  end(): string {
    return this.decoder.decode();
  }
}
