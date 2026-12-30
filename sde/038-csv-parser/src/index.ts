// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface CsvOptions {
  delimiter?: string; // L2
}

export class CsvError extends Error {
  constructor(message: string, readonly line: number) {
    super(`line ${line}: ${message}`);
    this.name = 'CsvError';
  }
}

export type RowHandler = (row: string[], line: number) => void;

export function parse(text: string, opts?: CsvOptions): string[][] {
  throw new Error('TODO');
}

export function parseWithHeaders(text: string, opts?: CsvOptions): Record<string, string>[] {
  throw new Error('TODO');
}

// L3
export class CsvStreamParser {
  constructor(opts: CsvOptions & { onRow: RowHandler }) {
    throw new Error('TODO: implement CsvStreamParser');
  }

  write(chunk: string): void {
    throw new Error('TODO');
  }

  end(): void {
    throw new Error('TODO');
  }
}
