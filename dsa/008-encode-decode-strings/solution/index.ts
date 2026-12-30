export function encode(strs: string[]): string {
  let out = '';
  for (const s of strs) out += `${s.length}#${s}`;
  return out;
}

const isDigit = (code: number) => code >= 48 && code <= 57; // '0'..'9'

export function decode(encoded: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < encoded.length) {
    let len = 0;
    const lenStart = i;
    while (i < encoded.length && isDigit(encoded.charCodeAt(i))) {
      len = len * 10 + (encoded.charCodeAt(i) - 48);
      i++;
    }
    if (i === lenStart) throw new SyntaxError(`expected a length at position ${i}`);
    if (i >= encoded.length || encoded[i] !== '#') throw new SyntaxError(`expected '#' at position ${i}`);
    i++; // skip '#'
    if (i + len > encoded.length) throw new SyntaxError(`length ${len} runs past the end of the input`);
    out.push(encoded.slice(i, i + len)); // the body is read by length, never scanned for '#'
    i += len;
  }
  return out;
}

/**
 * A small state machine. In 'length' state we collect digits; in 'body' state we collect
 * exactly `remaining` characters into `parts`. Each input character is handled once.
 */
export class StreamDecoder {
  private state: 'length' | 'body' = 'length';
  private lenDigits = 0; // how many digits we've read for the current length
  private len = 0;
  private remaining = 0;
  private parts: string[] = [];

  push(chunk: string): string[] {
    const out: string[] = [];
    let i = 0;
    while (i < chunk.length) {
      if (this.state === 'length') {
        const code = chunk.charCodeAt(i);
        if (isDigit(code)) {
          this.len = this.len * 10 + (code - 48);
          this.lenDigits++;
        } else if (code === 35 /* '#' */ && this.lenDigits > 0) {
          this.state = 'body';
          this.remaining = this.len;
          if (this.remaining === 0) this.finish(out);
        } else {
          throw new SyntaxError(`unexpected '${chunk[i]}' while reading a length`);
        }
        i++;
      } else {
        const take = Math.min(this.remaining, chunk.length - i);
        this.parts.push(chunk.slice(i, i + take));
        this.remaining -= take;
        i += take;
        if (this.remaining === 0) this.finish(out);
      }
    }
    return out;
  }

  end(): void {
    if (this.state === 'body' || this.lenDigits > 0) throw new SyntaxError('stream ended in the middle of an item');
  }

  private finish(out: string[]): void {
    out.push(this.parts.join(''));
    this.parts = [];
    this.state = 'length';
    this.len = 0;
    this.lenDigits = 0;
  }
}
