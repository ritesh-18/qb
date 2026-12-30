export type JsonPath = Array<string | number>;
export type FieldUpdate = { path: JsonPath; value: unknown };

// ---------- L1 ----------

/** Splits a stream of back-to-back JSON objects/arrays into complete values. */
export class JsonStreamSplitter {
  private buf = '';
  private depth = 0;
  private inString = false;
  private escaped = false;
  private start = 0; // where the current value starts in buf
  private scanned = 0; // how far we have scanned in buf

  push(chunk: string): unknown[] {
    this.buf += chunk;
    const out: unknown[] = [];
    for (let i = this.scanned; i < this.buf.length; i++) {
      const c = this.buf[i]!;
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (c === '\\') this.escaped = true;
        else if (c === '"') this.inString = false;
        continue;
      }
      if (this.depth === 0) {
        if (/\s/.test(c)) continue;
        if (c !== '{' && c !== '[') throw new SyntaxError(`unexpected '${c}' between values`);
        this.start = i;
      }
      if (c === '"') this.inString = true;
      else if (c === '{' || c === '[') this.depth++;
      else if (c === '}' || c === ']') {
        this.depth--;
        if (this.depth === 0) {
          out.push(JSON.parse(this.buf.slice(this.start, i + 1)));
          this.buf = this.buf.slice(i + 1);
          i = -1; // restart the scan on the shortened buffer
          this.start = 0;
        }
      }
    }
    this.scanned = this.buf.length;
    return out;
  }

  /** True while part of a value is buffered. */
  get pending(): boolean {
    return this.buf.trim().length > 0;
  }

  end(): void {
    if (this.pending) throw new SyntaxError('stream ended inside an incomplete JSON value');
  }
}

// ---------- L2 ----------

const NONE = Symbol('none'); // "no usable value before end of input"
type OnComplete = (path: JsonPath, value: unknown) => void;
const ESCAPES: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
const LITERALS: Array<[string, unknown]> = [['true', true], ['false', false], ['null', null]];

class PartialParser {
  private i = 0;
  constructor(private readonly s: string, private readonly onComplete?: OnComplete) {}

  parse(): unknown {
    const v = this.value([]);
    this.ws();
    if (this.i < this.s.length) throw new SyntaxError(`unexpected data at position ${this.i}`);
    return v === NONE ? undefined : v;
  }

  private ws(): void {
    while (this.i < this.s.length && /\s/.test(this.s[this.i]!)) this.i++;
  }

  private done(path: JsonPath, value: unknown): void {
    this.onComplete?.(path, value);
  }

  private value(path: JsonPath): unknown {
    this.ws();
    if (this.i >= this.s.length) return NONE;
    const c = this.s[this.i]!;
    if (c === '{') return this.object(path);
    if (c === '[') return this.array(path);
    if (c === '"') {
      const { value, closed } = this.string();
      if (closed) this.done(path, value);
      return value;
    }
    if (c === '-' || (c >= '0' && c <= '9')) return this.number(path);
    return this.literal(path);
  }

  private object(path: JsonPath): unknown {
    this.i++;
    const obj: Record<string, unknown> = {};
    for (;;) {
      this.ws();
      if (this.i >= this.s.length) return obj;
      const c = this.s[this.i]!;
      if (c === '}') {
        this.i++;
        this.done(path, obj);
        return obj;
      }
      if (c === ',') { this.i++; continue; }
      if (c !== '"') throw new SyntaxError(`expected key at position ${this.i}`);
      const key = this.string();
      if (!key.closed) return obj; // half a key is useless
      this.ws();
      if (this.i >= this.s.length) return obj;
      if (this.s[this.i] !== ':') throw new SyntaxError(`expected ':' at position ${this.i}`);
      this.i++;
      const v = this.value([...path, key.value]);
      if (v === NONE) return obj;
      obj[key.value] = v;
    }
  }

  private array(path: JsonPath): unknown {
    this.i++;
    const arr: unknown[] = [];
    for (;;) {
      this.ws();
      if (this.i >= this.s.length) return arr;
      const c = this.s[this.i]!;
      if (c === ']') {
        this.i++;
        this.done(path, arr);
        return arr;
      }
      if (c === ',') { this.i++; continue; }
      const v = this.value([...path, arr.length]);
      if (v === NONE) return arr;
      arr.push(v);
    }
  }

  private string(): { value: string; closed: boolean } {
    this.i++; // opening quote
    let out = '';
    while (this.i < this.s.length) {
      const c = this.s[this.i]!;
      if (c === '"') { this.i++; return { value: out, closed: true }; }
      if (c !== '\\') { out += c; this.i++; continue; }
      const e = this.s[this.i + 1];
      if (e === undefined) { this.i = this.s.length; break; } // dangling backslash: drop it
      if (e === 'u') {
        const hex = this.s.slice(this.i + 2, this.i + 6);
        if (hex.length < 4) { this.i = this.s.length; break; } // partial \u escape: drop it
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new SyntaxError(`bad unicode escape at ${this.i}`);
        out += String.fromCharCode(parseInt(hex, 16));
        this.i += 6;
        continue;
      }
      const mapped = ESCAPES[e];
      if (mapped === undefined) throw new SyntaxError(`bad escape \\${e} at ${this.i}`);
      out += mapped;
      this.i += 2;
    }
    return { value: out, closed: false };
  }

  private number(path: JsonPath): unknown {
    const rest = this.s.slice(this.i);
    const consumed = /^-?\d*(\.\d*)?([eE][+-]?\d*)?/.exec(rest)![0];
    this.i += consumed.length;
    const atEnd = this.i >= this.s.length;
    const valid = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(consumed)?.[0];
    if (!atEnd) {
      if (valid !== consumed) throw new SyntaxError(`bad number '${consumed}'`);
      const n = Number(consumed);
      this.done(path, n); // a following character proves the number is finished
      return n;
    }
    // At end of input "12" might become "123": usable, but not complete.
    return valid ? Number(valid) : NONE;
  }

  private literal(path: JsonPath): unknown {
    const rest = this.s.slice(this.i);
    for (const [word, value] of LITERALS) {
      if (rest.startsWith(word)) {
        this.i += word.length;
        this.done(path, value);
        return value;
      }
      if (rest.length < word.length && word.startsWith(rest)) {
        this.i = this.s.length;
        return NONE; // "tr" -> drop
      }
    }
    throw new SyntaxError(`unexpected '${rest[0]}' at position ${this.i}`);
  }
}

export function parsePartialJson(text: string): unknown {
  return new PartialParser(text).parse();
}

// ---------- L3 ----------

export class PartialJsonStream {
  private buf = '';
  private emitted = 0;

  constructor(private readonly onUpdate: (u: FieldUpdate) => void) {}

  push(chunk: string): void {
    this.buf += chunk;
    const completed: FieldUpdate[] = [];
    new PartialParser(this.buf, (path, value) => completed.push({ path, value })).parse();
    // Completion order is a prefix-stable sequence: new completions only appear at the end.
    for (; this.emitted < completed.length; this.emitted++) this.onUpdate(completed[this.emitted]!);
  }

  snapshot(): unknown {
    return parsePartialJson(this.buf);
  }
}
