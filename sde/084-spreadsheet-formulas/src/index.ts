// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type CellError = '#DIV/0!';
export type CellValue = number | CellError;

// L3
export class CycleError extends Error {
  constructor(readonly cell: string) {
    super(`circular reference involving ${cell}`);
    this.name = 'CycleError';
  }
}

/** Upper-cases and validates a cell name like 'a1' -> 'A1'. Throws RangeError if invalid. */
export function normalizeCell(name: string): string {
  throw new Error('TODO');
}

// L2: every cell in the rectangle between two corners, column by column.
export function expandRange(a: string, b: string): string[] {
  throw new Error('TODO');
}

export class Spreadsheet {
  constructor() {
    throw new Error('TODO: implement Spreadsheet');
  }

  // L1
  set(name: string, input: number | string): void {
    throw new Error('TODO');
  }

  get(name: string): CellValue {
    throw new Error('TODO');
  }

  getRaw(name: string): number | string | undefined {
    throw new Error('TODO');
  }

  // L3
  get evaluationCount(): number {
    throw new Error('TODO');
  }
}
