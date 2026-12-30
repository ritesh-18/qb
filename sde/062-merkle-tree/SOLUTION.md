# 062 · Merkle Tree Sync: Solution and analysis

## Why interviewers ask this

- **It's the standard answer to "how do two replicas find out what's different without sending everything?"** Amazon's Dynamo paper describes replicas exchanging Merkle trees for anti-entropy (background repair). Cassandra's `nodetool repair` builds Merkle trees per token range for the same reason. Git, IPFS and Certificate Transparency logs are built on the same idea, and blockchains use Merkle proofs so a light client can check one transaction without downloading a whole block.
- **It tests whether you understand hashing as a tool, not just a function call.** Why prefix leaves and nodes differently? Why does duplicating an odd node cause trouble? What does a proof actually prove?
- **It's a recursion and indexing exercise.** Off-by-one errors with odd levels and sibling indexes are where most candidates slip.

**At SDE-2 level, they expect you to:** build the tree and the root correctly in about 15 minutes, write proof generation and verification without hints, and explain how diffing gives you O(k log n) work for k differences. You should be able to say where this is used in real storage systems.

## The key idea

Every inner node is the hash of its two children. So the root summarises every block, and any change anywhere changes the root.

```
                 root = H(1 | n01 | n23)
                /                       \
       n01 = H(1 | a | b)         n23 = H(1 | c | d)
        /          \                /          \
  a = H(0|"a")  b = H(0|"b")  c = H(0|"c")  d = H(0|"d")
```

**Proof for `c`:** you need `d` (sibling, on the right) and `n01` (uncle, on the left). The verifier computes `H(1 | n01 | H(1 | H(0|"c") | d))` and compares with the root. That's log2(n) hashes instead of n blocks.

**Diff:** if the roots match, you're done. If not, compare the two children. Only follow the branches that differ:

```
root ≠ root'
 ├── n01 = n01'   → skip the whole left half
 └── n23 ≠ n23'
      ├── c = c'  → skip
      └── d ≠ d'  → leaf 3 differs
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Root hash | Store every level as an array (`levels[0]` = leaves). Domain-separate leaves (`0x00`) and inner nodes (`0x01`). Promote an odd node instead of duplicating it. |
| L2 | Proofs | The sibling of index `i` is `i ^ 1`. Go up by `i >>= 1`. Record which side the sibling is on, because hashing isn't commutative. |
| L3 | Diff | Walk both trees top-down together, pruning equal subtrees. Count comparisons so the efficiency is testable. Merge adjacent leaves into ranges, because sync works on ranges. |

### Why the 0x00 / 0x01 prefixes?

Without them, an inner node's hash `H(a || b)` is also the leaf hash of the 64-byte block `a || b`. An attacker could then present an inner node as a "leaf" and produce a valid-looking proof for data that was never stored. This is called a **second-preimage attack**. Certificate Transparency (RFC 6962) uses exactly these prefixes.

### Why not duplicate the odd node like Bitcoin?

Bitcoin pairs the last node with itself. That makes the lists `[a, b, c]` and `[a, b, c, c]` produce the same root, which caused a real bug (CVE-2012-2459) where a block could be made invalid by duplicating transactions. Promoting the node unchanged avoids this. The test `promotes an odd node instead of duplicating it` checks it.

### Why store all levels?

You could build only the root, but proofs and diffs need inner nodes. Storing every level costs about 2n hashes, which is small, and makes both operations simple array lookups. In a real system with millions of keys, you'd fix the tree depth (Cassandra uses a fixed-depth tree over token ranges) and hash *buckets* of keys at the leaves.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function hashNode(leftHex: string, rightHex: string): string {
  return createHash('sha256').update(NODE_PREFIX)
    .update(Buffer.from(leftHex, 'hex')).update(Buffer.from(rightHex, 'hex')).digest('hex');
}

// building
while (current.length > 1) {
  const next: string[] = [];
  for (let i = 0; i < current.length; i += 2) {
    const left = current[i]!;
    const right = current[i + 1];
    next.push(right === undefined ? left : hashNode(left, right)); // promote odd node
  }
  levels.push(next);
  current = next;
}

// proof
for (let level = 0; level < this.levels.length - 1; level++) {
  const sibling = i ^ 1;
  if (sibling < this.levels[level]!.length) {
    steps.push({ hash: this.levels[level]![sibling]!, position: i % 2 === 0 ? 'right' : 'left' });
  }
  i >>= 1;
}

// diff
const walk = (level: number, index: number): void => {
  nodesCompared++;
  if (this.levels[level]![index] === other.levels[level]![index]) return; // prune
  if (level === 0) { /* add or extend a range */ return; }
  walk(level - 1, index * 2);
  if (index * 2 + 1 < this.levels[level - 1]!.length) walk(level - 1, index * 2 + 1);
};
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| Build | O(n) hashes | O(n) (about 2n hashes stored) |
| `root`, `leafCount`, `height` | O(1) | O(1) |
| `proof(i)` | O(log n) | O(log n) |
| `verifyProof` | O(log n) hashes | O(1) extra |
| `diff` with k differing leaves | O(k log n) comparisons, O(n) in the worst case | O(log n) recursion + output |

## Common mistakes

1. **Hashing the hex strings instead of the raw bytes** in `hashNode`. It still "works" inside your own code, but it won't match any other implementation and it doubles the input size.
2. **No domain separation** between leaves and inner nodes. Explain the second-preimage problem if asked why.
3. **Duplicating the odd node**, which makes different block lists share a root.
4. **Forgetting the sibling's side in the proof.** `H(x | y)` is not `H(y | x)`, so a proof without positions can't be verified.
5. **Adding a proof step at a promoted level.** There's no sibling there. Adding the node's own hash breaks verification.
6. **Diffing by comparing all leaves.** That's O(n) and misses the point. Prune equal subtrees.
7. **Returning a flat list of indexes** instead of merged ranges. Sync protocols request ranges, so `[2,3,4]` should be `[2,5)`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| hashLeaf uses a 0x00 prefix | Pins the exact hashing scheme, and accepts both strings and bytes. |
| single block / 4 blocks | The base case and the normal bottom-up build. |
| promotes an odd node | Catches the Bitcoin-style duplication bug (mistake 3). |
| changes when any block or the order changes | The whole point of a Merkle root. |
| every leaf of a 7-block tree verifies | Proofs on an odd-sized tree, including promoted levels. |
| proof length skips promoted levels | Catches mistake 5. |
| proof steps say which side | Pins the exact proof format (mistake 4). |
| rejects wrong data, root, or index | A proof must fail when anything is off. |
| finds a single change in O(log n) | Proves the diff prunes (mistake 6). |
| merges adjacent leaves into ranges | Mistake 7. |
| odd-sized last leaf / all different / different counts | Edge cases in the diff walk. |

## How to test

```bash
cd practice/sde
npm test -- 062
npx vitest 062                  # watch mode
npx vitest run 062 -t "L2"      # one level
npm run test:solution -- 062
```

## Follow-up questions to expect

- **"The data is a key-value store with millions of keys that change all the time. How do you build the tree?"** Don't hash individual keys as leaves. Split the key space into a fixed number of buckets (for example, by hash prefix or token range) and hash each bucket's contents. The tree shape stays fixed, so two replicas can compare it even if they hold different keys. That's what Cassandra and DynamoDB-style systems do.
- **"How do the two replicas actually exchange trees over the network?"** Level by level. Replica A sends the root. If B's differs, A sends the children of the differing nodes, and so on. Only differing branches cross the network, so the cost is O(k log n) hashes, not the whole tree.
- **"Rebuilding the tree on every write is expensive. What do you do?"** Update incrementally: changing one leaf only changes the hashes on its path to the root, which is O(log n) work. Or rebuild in the background on a schedule, accepting that the tree is slightly stale, which is fine for anti-entropy.
- **"Why sha256? Would a faster hash work?"** For repair between your own replicas, a fast non-cryptographic hash like xxHash is often enough, because nobody is attacking you. When untrusted parties verify proofs (blockchains, transparency logs), you need a cryptographic hash.
- **"What does a proof of inclusion not prove?"** It proves the block is in the tree with that root. It doesn't prove the root is the "right" one. You need to get the root from a trusted source, such as a signed block header or a signed tree head.
