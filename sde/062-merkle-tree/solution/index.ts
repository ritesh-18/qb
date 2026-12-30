import { createHash } from 'node:crypto';

export type Block = string | Uint8Array;

export interface ProofStep {
  hash: string; // hex hash of the sibling node
  position: 'left' | 'right'; // where the sibling sits relative to the running hash
}

export interface DiffResult {
  ranges: Array<[number, number]>; // half-open [start, end) leaf ranges that differ
  nodesCompared: number;
}

const LEAF_PREFIX = Buffer.from([0x00]);
const NODE_PREFIX = Buffer.from([0x01]);

function toBytes(block: Block): Buffer {
  return typeof block === 'string' ? Buffer.from(block, 'utf8') : Buffer.from(block);
}

/** sha256(0x00 || block), hex. The prefix stops a leaf being confused with an inner node. */
export function hashLeaf(block: Block): string {
  return createHash('sha256').update(LEAF_PREFIX).update(toBytes(block)).digest('hex');
}

/** sha256(0x01 || leftBytes || rightBytes), hex. */
export function hashNode(leftHex: string, rightHex: string): string {
  return createHash('sha256')
    .update(NODE_PREFIX)
    .update(Buffer.from(leftHex, 'hex'))
    .update(Buffer.from(rightHex, 'hex'))
    .digest('hex');
}

export class MerkleTree {
  // levels[0] = leaf hashes, levels[last] = [root]
  private readonly levels: string[][];

  constructor(blocks: Block[]) {
    if (blocks.length === 0) throw new RangeError('a Merkle tree needs at least one block');
    const levels: string[][] = [blocks.map(hashLeaf)];
    let current = levels[0]!;
    while (current.length > 1) {
      const next: string[] = [];
      for (let i = 0; i < current.length; i += 2) {
        const left = current[i]!;
        const right = current[i + 1];
        // An odd node out is promoted unchanged (no duplication).
        next.push(right === undefined ? left : hashNode(left, right));
      }
      levels.push(next);
      current = next;
    }
    this.levels = levels;
  }

  get root(): string {
    return this.levels[this.levels.length - 1]![0]!;
  }

  get leafCount(): number {
    return this.levels[0]!.length;
  }

  get height(): number {
    return this.levels.length - 1;
  }

  proof(index: number): ProofStep[] {
    if (!Number.isInteger(index) || index < 0 || index >= this.leafCount) {
      throw new RangeError(`leaf index ${index} out of range`);
    }
    const steps: ProofStep[] = [];
    let i = index;
    for (let level = 0; level < this.levels.length - 1; level++) {
      const nodes = this.levels[level]!;
      const sibling = i ^ 1;
      if (sibling < nodes.length) {
        steps.push({ hash: nodes[sibling]!, position: i % 2 === 0 ? 'right' : 'left' });
      }
      i >>= 1;
    }
    return steps;
  }

  diff(other: MerkleTree): DiffResult {
    if (other.leafCount !== this.leafCount) {
      throw new RangeError('can only diff trees with the same number of leaves');
    }
    const ranges: Array<[number, number]> = [];
    let nodesCompared = 0;
    const walk = (level: number, index: number): void => {
      nodesCompared++;
      if (this.levels[level]![index] === other.levels[level]![index]) return;
      if (level === 0) {
        const last = ranges[ranges.length - 1];
        if (last && last[1] === index) last[1] = index + 1; // merge adjacent ranges
        else ranges.push([index, index + 1]);
        return;
      }
      const below = this.levels[level - 1]!;
      walk(level - 1, index * 2);
      if (index * 2 + 1 < below.length) walk(level - 1, index * 2 + 1);
    };

    walk(this.levels.length - 1, 0);
    return { ranges, nodesCompared };
  }
}

export function verifyProof(block: Block, proof: ProofStep[], root: string): boolean {
  let hash = hashLeaf(block);
  for (const step of proof) {
    hash = step.position === 'right' ? hashNode(hash, step.hash) : hashNode(step.hash, hash);
  }
  return hash === root;
}
