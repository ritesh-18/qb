import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { MerkleTree, hashLeaf, hashNode, verifyProof } from '../src/index';

const blocks = (n: number, prefix = 'block') => Array.from({ length: n }, (_, i) => `${prefix}-${i}`);

describe('L1 · root hash', () => {
  it('hashLeaf uses a 0x00 prefix, so it differs from a plain sha256', () => {
    const plain = createHash('sha256').update('hello').digest('hex');
    const prefixed = createHash('sha256').update(Buffer.from([0])).update('hello').digest('hex');
    expect(hashLeaf('hello')).toBe(prefixed);
    expect(hashLeaf('hello')).not.toBe(plain);
    expect(hashLeaf(new TextEncoder().encode('hello'))).toBe(prefixed);
  });

  it('a single block tree has the leaf hash as its root and height 0', () => {
    const t = new MerkleTree(['only']);
    expect(t.root).toBe(hashLeaf('only'));
    expect(t.leafCount).toBe(1);
    expect(t.height).toBe(0);
  });

  it('builds the root bottom-up for 4 blocks', () => {
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(hashLeaf) as [string, string, string, string];
    const t = new MerkleTree(['a', 'b', 'c', 'd']);
    expect(t.root).toBe(hashNode(hashNode(a, b), hashNode(c, d)));
    expect(t.height).toBe(2);
  });

  it('promotes an odd node instead of duplicating it', () => {
    const [a, b, c] = ['a', 'b', 'c'].map(hashLeaf) as [string, string, string];
    const t = new MerkleTree(['a', 'b', 'c']);
    expect(t.root).toBe(hashNode(hashNode(a, b), c));
    // Bitcoin-style duplication would make [a,b,c] and [a,b,c,c] collide. Ours must not.
    expect(new MerkleTree(['a', 'b', 'c', 'c']).root).not.toBe(t.root);
  });

  it('changes when any block or the order changes', () => {
    const base = new MerkleTree(blocks(8)).root;
    const changed = blocks(8);
    changed[5] = 'tampered';
    expect(new MerkleTree(changed).root).not.toBe(base);
    expect(new MerkleTree(blocks(8).reverse()).root).not.toBe(base);
    expect(new MerkleTree(blocks(8)).root).toBe(base);
  });

  it('rejects an empty block list', () => {
    expect(() => new MerkleTree([])).toThrow(RangeError);
  });
});

describe('L2 · proofs of inclusion', () => {
  it('every leaf of a 7-block tree has a proof that verifies', () => {
    const data = blocks(7);
    const t = new MerkleTree(data);
    data.forEach((block, i) => {
      expect(verifyProof(block, t.proof(i), t.root)).toBe(true);
    });
  });

  it('proof length is about log2(n) and skips promoted levels', () => {
    const t = new MerkleTree(blocks(8));
    expect(t.proof(3)).toHaveLength(3);
    const odd = new MerkleTree(blocks(5));
    // Leaf 4 is promoted twice, then paired with the left subtree's root.
    expect(odd.proof(4)).toHaveLength(1);
    expect(odd.proof(4)[0]!.position).toBe('left');
  });

  it('proof steps say which side the sibling is on', () => {
    const t = new MerkleTree(['a', 'b', 'c', 'd']);
    const p = t.proof(2);
    expect(p).toEqual([
      { hash: hashLeaf('d'), position: 'right' },
      { hash: hashNode(hashLeaf('a'), hashLeaf('b')), position: 'left' },
    ]);
  });

  it('rejects the wrong data, the wrong root, or a proof for another leaf', () => {
    const data = blocks(6);
    const t = new MerkleTree(data);
    expect(verifyProof('block-9', t.proof(2), t.root)).toBe(false);
    expect(verifyProof(data[2]!, t.proof(2), new MerkleTree(blocks(6, 'x')).root)).toBe(false);
    expect(verifyProof(data[2]!, t.proof(3), t.root)).toBe(false);
  });

  it('a one-block tree has an empty proof', () => {
    const t = new MerkleTree(['solo']);
    expect(t.proof(0)).toEqual([]);
    expect(verifyProof('solo', [], t.root)).toBe(true);
  });

  it('rejects out-of-range indexes', () => {
    const t = new MerkleTree(blocks(4));
    expect(() => t.proof(4)).toThrow(RangeError);
    expect(() => t.proof(-1)).toThrow(RangeError);
  });
});

describe('L3 · diffing two trees', () => {
  it('identical trees need one comparison and have no differences', () => {
    const a = new MerkleTree(blocks(16));
    const b = new MerkleTree(blocks(16));
    expect(a.diff(b)).toEqual({ ranges: [], nodesCompared: 1 });
  });

  it('finds a single changed block in O(log n) comparisons', () => {
    const data = blocks(1024);
    const changed = [...data];
    changed[700] = 'changed';
    const result = new MerkleTree(data).diff(new MerkleTree(changed));
    expect(result.ranges).toEqual([[700, 701]]);
    expect(result.nodesCompared).toBeLessThanOrEqual(2 * 10 + 1);
  });

  it('merges adjacent differing leaves into ranges', () => {
    const data = blocks(10);
    const changed = [...data];
    for (const i of [2, 3, 4, 8]) changed[i] = `new-${i}`;
    expect(new MerkleTree(data).diff(new MerkleTree(changed)).ranges).toEqual([
      [2, 5],
      [8, 9],
    ]);
  });

  it('handles a changed last leaf in an odd-sized tree', () => {
    const data = blocks(7);
    const changed = [...data];
    changed[6] = 'z';
    expect(new MerkleTree(data).diff(new MerkleTree(changed)).ranges).toEqual([[6, 7]]);
  });

  it('every leaf different gives one full range', () => {
    const r = new MerkleTree(blocks(5, 'a')).diff(new MerkleTree(blocks(5, 'b')));
    expect(r.ranges).toEqual([[0, 5]]);
  });

  it('refuses to diff trees with different leaf counts', () => {
    expect(() => new MerkleTree(blocks(4)).diff(new MerkleTree(blocks(5)))).toThrow(RangeError);
  });
});
