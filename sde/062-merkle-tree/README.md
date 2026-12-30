# 062 · Merkle Tree Sync

**Topic:** distributed systems, hashing, anti-entropy · **Asked at:** storage and infra teams (Amazon DynamoDB, Cassandra-style stores, Git/IPFS-like systems, blockchain teams such as Polygon)

Build a Merkle tree over a list of data blocks, prove that a block is part of the tree, and compare two trees to find which blocks differ without comparing every block. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 062                # your code
npm run test:solution -- 062   # the reference solution
```

---

## L1 · Build the root hash

```ts
const tree = new MerkleTree(['a', 'b', 'c', 'd']);
tree.root;       // hashNode(hashNode(hashLeaf('a'), hashLeaf('b')), hashNode(hashLeaf('c'), hashLeaf('d')))
tree.leafCount;  // 4
tree.height;     // 2
```

- A `Block` is a `string` (UTF-8 encoded) or a `Uint8Array`.
- `hashLeaf(block)` returns `sha256(0x00 || blockBytes)` as lowercase hex. Use `node:crypto`.
- `hashNode(leftHex, rightHex)` returns `sha256(0x01 || leftBytes || rightBytes)` as lowercase hex, where `leftBytes` are the 32 raw bytes of the hex string (not the hex characters).
- Build level by level: pair nodes `(0,1)`, `(2,3)`, and so on. If a level has an **odd** number of nodes, the last one is **promoted unchanged** to the next level. Do not duplicate it.
- `root` is the single hash at the top. A one-block tree's root is `hashLeaf(block)`.
- `leafCount` is the number of blocks. `height` is the number of levels above the leaves (0 for one block).
- An empty block list throws a `RangeError`.

## L2 · Proof of inclusion

- `tree.proof(index): ProofStep[]` returns the sibling hashes needed to rebuild the root from leaf `index`, from the bottom up. Each step is `{ hash, position }`, where `position` says where the **sibling** sits: `'right'` means "running hash is on the left, sibling on the right".
- A level where the node was promoted (no sibling) adds **no** step.
- `verifyProof(block, proof, root): boolean` hashes the block as a leaf, folds in each step with `hashNode`, and checks the result equals `root`.
- An index that isn't an integer in `[0, leafCount)` throws a `RangeError`.

## L3 · Diff two trees

- `a.diff(b): DiffResult` returns `{ ranges, nodesCompared }`.
- `ranges` lists the leaf indexes whose hashes differ, as sorted, **half-open** `[start, end)` pairs, with adjacent indexes merged (`[2,3]` and `[3,4]` become `[2,4]`).
- Walk both trees from the root at the same time. Compare a pair of nodes (that's one comparison, counted in `nodesCompared`). If they're equal, skip that whole subtree. If not, compare their children.
- Identical trees therefore need exactly 1 comparison. A single changed leaf in a 1024-leaf tree must need at most `2 × 10 + 1` comparisons.
- Trees with a different `leafCount` throw a `RangeError`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
