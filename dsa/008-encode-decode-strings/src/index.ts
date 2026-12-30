// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** L1: '<length>#<string>' for each string, concatenated. */
export function encode(strs: string[]): string {
  throw new Error('TODO');
}

/** L1 (L2: O(n), throws SyntaxError on malformed input). */
export function decode(encoded: string): string[] {
  throw new Error('TODO');
}

/** L3: decodes data that arrives in arbitrary chunks. */
export class StreamDecoder {
  push(chunk: string): string[] {
    throw new Error('TODO');
  }

  end(): void {
    throw new Error('TODO');
  }
}
