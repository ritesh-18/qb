# 055 · Scaled Dot-Product Attention: Solution and analysis

## Why interviewers ask this

- **It's the one formula behind every model you call.** `softmax(QKᵀ/√d)·V` decides which earlier tokens each token "looks at". An AI engineer who can write it can also reason about the things that cost money in production: context length, the KV cache, and why long prompts are slow.
- **Masks are where the bugs are.** The causal mask is what makes a decoder model generate left to right. Getting the mask wrong during fine-tuning or in a custom inference loop leaks future tokens and produces a model that looks great in training and fails at inference.
- **Shapes are a good test of clear thinking.** Multi-head attention is mostly reshaping. Interviewers watch whether you track `nq`, `nk`, `d`, `dv` and `dh` without getting lost.

**What's expected from a 2-year AI engineer:** a correct matmul and attention with the `1/√d` scale (L1), a causal mask including the "queries after cached keys" case (L2), and multi-head attention with split, per-head attention, concat and output projection (L3). You won't be asked to write CUDA, but you should know that real implementations fuse these steps (FlashAttention) to avoid storing the full `nq × nk` score matrix.

## The key idea

Each query asks "which keys match me?" The dot product measures the match, softmax turns the matches into weights that sum to 1, and the output is the weighted average of the values.

```
          keys →
        k0    k1    k2
q0  [ 0.9   0.1   0.0 ]      output_0 = 0.9·v0 + 0.1·v1 + 0.0·v2
q1  [ 0.2   0.5   0.3 ]      output_1 = 0.2·v0 + 0.5·v1 + 0.3·v2
q2  [ 0.1   0.1   0.8 ]
          weights (each row sums to 1)
```

**Why divide by √d.** If the components of q and k are roughly independent with variance 1, their dot product has variance `d`. For `d = 128` the scores spread over a range of tens, softmax becomes almost one-hot, and its gradients vanish. Dividing by `√d` brings the variance back to about 1.

**Causal mask.** Setting a score to `-Infinity` makes its weight exactly 0 after softmax:

```
causalMask(3)          causalMask(2, 5)  (2 new tokens after 3 cached ones)
[1 0 0]                [1 1 1 1 0]
[1 1 0]                [1 1 1 1 1]
[1 1 1]
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | matmul, softmax, attention | Validate shapes up front; i-p-j loop order; stable softmax per row. |
| L2 | Causal and custom masks | `-Infinity` before softmax; combine masks with AND; offset `nk − nq` for cached keys; fully masked rows become zeros. |
| L3 | Multi-head attention | Project, split columns, attend per head with scale `√dh`, concat, project with `Wo`. |

**The offset in the causal mask.** During generation with a KV cache, you compute attention for only the new token(s), while K and V hold every earlier position. The new query sits at position `nk − nq + i`, so it may see every key up to that position. Using the plain lower triangle here would hide almost the whole context from the new token. The test `causalMask(2, 5)` covers this.

**Fully masked rows.** Padding in a batch can leave a query with no valid keys. A naive softmax computes `0/0 = NaN`, and one `NaN` spreads through the whole network. Returning zeros is a common, safe convention.

**Why multiple heads.** One head can only produce one weighted average per token. Several heads, each on its own slice of the features, can look at different things: one at the previous token, one at the subject of the sentence. The total work is the same as one wide head, because each head has width `d / h`.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The essential parts:

```ts
export function attention(Q: Matrix, K: Matrix, V: Matrix, opts: AttentionOptions = {}): AttentionResult {
  // ... shape checks ...
  const scale = 1 / Math.sqrt(d);
  const scores = matmul(Q, transpose(K)).map((row) => row.map((x) => x * scale));
  const masks: boolean[][][] = [];
  if (opts.causal) masks.push(causalMask(nq, nk));
  if (opts.mask) masks.push(opts.mask);
  for (const mask of masks)
    for (let i = 0; i < nq; i++) for (let j = 0; j < nk; j++) if (!mask[i][j]) scores[i][j] = -Infinity;
  const weights = softmaxRows(scores);       // all -Infinity row → zeros
  return { output: matmul(weights, V), weights };
}

export function causalMask(nq: number, nk = nq): boolean[][] {
  const offset = nk - nq;
  return Array.from({ length: nq }, (_, i) => Array.from({ length: nk }, (_, j) => j <= i + offset));
}
```

```ts
export function multiHeadAttention(X, w, numHeads, opts = {}) {
  const Q = splitHeads(matmul(X, w.Wq), numHeads);
  const K = splitHeads(matmul(X, w.Wk), numHeads);
  const V = splitHeads(matmul(X, w.Wv), numHeads);
  const results = Q.map((q, h) => attention(q, K[h], V[h], { causal: opts.causal }));
  return { output: matmul(concatHeads(results.map((r) => r.output)), w.Wo), weights: results.map((r) => r.weights) };
}
```

## Complexity

With sequence length n, model width d and h heads:

- `matmul` of `(n × k)·(k × m)`: O(n k m).
- Attention: O(n² d) time for `QKᵀ` and `weights·V`, and **O(n²) memory** for the weight matrix. This quadratic cost is why long context is expensive.
- Projections in multi-head attention: O(n d²) for the four matmuls.
- Per head: O(n² × d/h). Summed over h heads: still O(n² d).

FlashAttention computes the same result in blocks, without ever storing the full `n × n` matrix, which cuts memory to O(n) and makes it much faster on GPUs.

## Common mistakes

1. Forgetting the `1/√d` scale, or scaling by `d` instead of `√d`.
2. In multi-head attention, scaling by `√dModel` instead of `√dh` (the head width).
3. Applying the mask after the softmax (multiplying weights by 0), which leaves rows that no longer sum to 1.
4. Using a large negative number like `-1e9` and then adding something to it, or using `-Infinity` without handling fully masked rows, which yields `NaN`.
5. Building the causal mask as a plain lower triangle when queries and keys have different lengths.
6. Splitting heads by **rows** (tokens) instead of **columns** (features).
7. Forgetting the output projection `Wo`.
8. Writing matmul with the i-j-p loop order on big matrices. It's correct, but it walks `b` column by column, which is slow because of cache misses.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| matmul values and shapes | Basic linear algebra. |
| bad shapes | Clear `RangeError` instead of `undefined` maths. |
| transpose, softmaxRows | Helpers, including large values. |
| attention by hand | Scale, softmax and mixing are all exact. |
| rows sum to 1, output shape | `nq × dv` output, valid distributions. |
| stability, mismatched shapes | No `NaN` for big scores; Q/K/V checks. |
| square causal mask | Lower triangle. |
| causal mask with cached keys | The `nk − nq` offset. |
| first query sees only key 0 | Mask wired into attention. |
| future rows don't change earlier outputs | The property a causal mask exists for. |
| custom mask, fully masked row | Zeros, never `NaN`. |
| mask shape | Validation. |
| split / concat | Columns, not rows. |
| width not divisible by heads | Validation. |
| one head = plain attention | Sanity check. |
| two heads = attention per slice | Heads are independent and use their own scale. |
| projections | Wq, Wk, Wv and Wo are all applied in the right place. |
| causal multi-head | Mask passes through to every head. |

## How to test

```bash
cd practice/ai
npm test -- 055
npx vitest 055                  # watch mode
npx vitest run 055 -t "L2"      # one level
npm run test:solution -- 055
```

## Follow-up questions to expect

- **"What is the KV cache, and why does it make generation faster?"** When generating token t, the keys and values of tokens 0…t−1 don't change. Store them and compute K and V only for the new token, so each step costs O(t·d) instead of recomputing everything. The catch is memory: the cache grows with sequence length × layers × heads, which limits batch size.
- **"Why is a 200k-token context expensive?"** Attention is O(n²) in time, and the KV cache is O(n) memory per request. Providers charge more for long prompts and may use tricks such as prompt caching to reuse computed prefixes.
- **"What are multi-query and grouped-query attention?"** Several query heads share one set of key and value heads. That shrinks the KV cache a lot with a small quality cost. Llama 2 70B and many later models use grouped-query attention.
- **"How do padding masks work in a batch?"** Each sequence is padded to the same length, and a mask blocks the padded keys so real tokens never attend to them. Combine it with the causal mask using AND, as in L2.
- **"How does the model know the order of tokens if attention is just a weighted average?"** Attention itself ignores order. Positional information is added: learned or sinusoidal position embeddings in the original transformer, or rotary embeddings (RoPE), which rotate Q and K by an angle based on position, in most modern LLMs.
