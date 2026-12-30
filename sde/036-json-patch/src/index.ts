// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export type Operation =
  | { op: 'add'; path: string; value: JsonValue }
  | { op: 'remove'; path: string }
  | { op: 'replace'; path: string; value: JsonValue }
  | { op: 'test'; path: string; value: JsonValue }; // 'test' is L2

// L2
export class PatchError extends Error {
  constructor(message: string, readonly index: number) {
    super(message);
    this.name = 'PatchError';
  }
}

// L3
export interface Conflict {
  path: string;
  base: JsonValue | undefined;
  ours: JsonValue | undefined;
  theirs: JsonValue | undefined;
}

export function deepEqual(a: JsonValue | undefined, b: JsonValue | undefined): boolean {
  throw new Error('TODO');
}

export function diff(a: JsonValue, b: JsonValue): Operation[] {
  throw new Error('TODO');
}

// L2
export function apply(doc: JsonValue, patch: Operation[]): JsonValue {
  throw new Error('TODO');
}

// L3
export function invert(doc: JsonValue, patch: Operation[]): Operation[] {
  throw new Error('TODO');
}

export function merge3(
  base: JsonValue,
  ours: JsonValue,
  theirs: JsonValue,
): { merged: JsonValue; conflicts: Conflict[] } {
  throw new Error('TODO');
}
