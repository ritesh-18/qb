// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** A stable, well-mixed, unsigned 32-bit string hash. */
export function hash32(input: string): number {
  throw new Error('TODO');
}

export interface HashRingOptions {
  virtualNodes?: number; // L2, points per physical node, default 1
  hash?: (input: string) => number; // default hash32
}

// L3: keys whose owner differs between two assignments, in the order of `before`
export function movedKeys(before: Map<string, string | undefined>, after: Map<string, string | undefined>): string[] {
  throw new Error('TODO');
}

export class HashRing {
  constructor(options: HashRingOptions = {}) {
    throw new Error('TODO: implement HashRing');
  }

  addNode(id: string): boolean {
    throw new Error('TODO');
  }

  removeNode(id: string): boolean {
    throw new Error('TODO');
  }

  nodes(): string[] {
    throw new Error('TODO');
  }

  getNode(key: string): string | undefined {
    throw new Error('TODO');
  }

  // L2
  distribution(keys: string[]): Record<string, number> {
    throw new Error('TODO');
  }

  // L3
  getNodes(key: string, n: number): string[] {
    throw new Error('TODO');
  }

  assign(keys: string[]): Map<string, string | undefined> {
    throw new Error('TODO');
  }
}
