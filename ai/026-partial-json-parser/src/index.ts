// Write your solution here. Keep exported names and signatures.

export type JsonPath = Array<string | number>;
export type FieldUpdate = { path: JsonPath; value: unknown };

// ---------- L1 ----------

export class JsonStreamSplitter {
  constructor() {
    throw new Error('TODO: implement JsonStreamSplitter');
  }

  push(chunk: string): unknown[] {
    throw new Error('TODO');
  }

  get pending(): boolean {
    throw new Error('TODO');
  }

  end(): void {
    throw new Error('TODO');
  }
}

// ---------- L2 ----------

export function parsePartialJson(text: string): unknown {
  throw new Error('TODO');
}

// ---------- L3 ----------

export class PartialJsonStream {
  constructor(onUpdate: (u: FieldUpdate) => void) {
    throw new Error('TODO: implement PartialJsonStream');
  }

  push(chunk: string): void {
    throw new Error('TODO');
  }

  snapshot(): unknown {
    throw new Error('TODO');
  }
}
