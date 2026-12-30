// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Block = string | Uint8Array;

// L2
export interface ProofStep {
  hash: string; // hex hash of the sibling node
  position: 'left' | 'right'; // where the sibling sits relative to the running hash
}

// L3
export interface DiffResult {
  ranges: Array<[number, number]>; // half-open [start, end) leaf ranges that differ
  nodesCompared: number;
}

/** sha256(0x00 || block), as lowercase hex. */
export function hashLeaf(block: Block): string {
  throw new Error('TODO');
}

/** sha256(0x01 || bytes(leftHex) || bytes(rightHex)), as lowercase hex. */
export function hashNode(leftHex: string, rightHex: string): string {
  throw new Error('TODO');
}

export class MerkleTree {
  constructor(blocks: Block[]) {
    throw new Error('TODO: implement MerkleTree');
  }

  get root(): string {
    throw new Error('TODO');
  }

  get leafCount(): number {
    throw new Error('TODO');
  }

  get height(): number {
    throw new Error('TODO');
  }

  // L2
  proof(index: number): ProofStep[] {
    throw new Error('TODO');
  }

  // L3
  diff(other: MerkleTree): DiffResult {
    throw new Error('TODO');
  }
}

// L2
export function verifyProof(block: Block, proof: ProofStep[], root: string): boolean {
  throw new Error('TODO');
}
