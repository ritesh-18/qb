# 008 · Vector Math Library: Solution and analysis

## Why interviewers ask this

- **Similarity search is the core of retrieval.** Embedding models turn text into vectors; "relevant" means "the vectors point in a similar direction". If you can't write cosine similarity and top-k by hand, it's hard to debug a retriever that returns odd results.
- **It tests performance thinking in JavaScript.** Arrays of numbers vs `Float32Array`, normalizing once at insert time, a heap instead of a full sort, avoiding allocations in the hot loop. These are the same ideas vector databases use, at a smaller scale.
- **Quantization is a real cost lever.** Vector databases and embedding APIs offer int8 and binary vectors because memory is the main cost of a large index. You should be able to explain the trade-off and **measure** it with recall.

**What they expect from a 2-year AI engineer:** correct math with edge cases (zero vectors, length mismatch), the "normalize once, then dot product" trick, a heap-based top-k, and a clear explanation of quantization with a recall measurement instead of a guess.

## The key idea

Cosine similarity measures the angle between two vectors and ignores their length:

```
cos(a, b) = (a · b) / (|a| × |b|)
```

If every stored vector is **normalized to length 1 at insert time**, and the query is normalized once, cosine becomes a plain dot product. That's one multiply-add per dimension and no square roots in the search loop. Many embedding APIs already return normalized vectors, which is why "dot product" and "cosine" give the same ranking for them.

Store all rows in **one flat `Float32Array`**: row `r` lives at `[r × dim, (r + 1) × dim)`. That's compact (4 bytes per value instead of 8 for a JavaScript number, and no per-row object overhead) and cache-friendly.

Top-k with a **min-heap of size k**: the root is the worst hit you're keeping. Each new score is compared with the root in O(1), and only replaces it, in O(log k), when it's better. That's O(n log k) instead of O(n log n) for sorting everything.

**Quantization** stores each value in 1 byte:

```
v     = [ 0.5,  -1.0,  0.25 ]      scale = max|v| / 127 = 1/127
int8  = [ 64,  -127,   32   ]      (0.5 × 127 = 63.5 → 64)
back  = [ 0.504, -1.0, 0.252 ]     error ≤ scale / 2
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | basic math | `ArrayLike` input; zero vectors give 0, not `NaN`; length checks. |
| L2 | matrix + top-k | Normalize at insert; one flat `Float32Array` that doubles; size-k heap; stable tie-break. |
| L3 | int8 | Per-row symmetric scale; float query against int8 rows (asymmetric); measure recall against exact search. |

**Why a per-row scale?** One global scale would be set by the largest value in the whole index, so rows with small values would use only a few of the 255 levels. A per-row scale costs 4 extra bytes per row and keeps precision.

**Why keep the query in float?** It's one vector, so memory doesn't matter, and it removes half of the rounding error. This is called asymmetric distance computation.

**Why measure recall instead of score error?** Users care whether the right documents come back, not whether a score is 0.812 or 0.809. Recall@k against exact search answers that directly.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The search loop:

```ts
topK(query: Vec, k: number): Hit[] {
  const q = unitF32(query);
  const best = new TopK(Math.min(k, this.rows));
  for (let r = 0; r < this.rows; r++) {
    let s = 0;
    const off = r * this.dim;
    for (let i = 0; i < this.dim; i++) s += this.data[off + i]! * q[i]!;
    best.push({ index: r, score: s });
  }
  return best.sorted();
}
```

The heap's ordering rule (the root is the worst kept hit):

```ts
private worse(a: Hit, b: Hit) {
  return a.score < b.score || (a.score === b.score && a.index > b.index);
}
```

Quantization:

```ts
const scale = maxAbs / 127;
if (scale > 0) for (let i = 0; i < v.length; i++) {
  data[i] = Math.max(-127, Math.min(127, Math.round(v[i]! / scale)));
}
```

## Complexity

- **dot, norm, cosine, normalize:** O(d) time. `normalize` uses O(d) space.
- **add:** O(d) amortized (doubling makes the occasional copy cheap on average).
- **topK:** O(n × d + n log k) time, O(k) extra space.
- **Memory:** float32 uses 4 bytes per value; int8 uses 1 byte plus 4 bytes of scale per row. For 1 million 768-dimensional vectors, that's about 3 GB vs about 0.77 GB.

## Common mistakes

1. Dividing by zero for zero vectors and returning `NaN`, which then sorts unpredictably and poisons the results.
2. Re-computing norms for every row on every query, instead of normalizing once at insert time.
3. Sorting all n scores to get the top 10.
4. Storing vectors as arrays of JavaScript numbers or objects, which uses more than twice the memory and is slower to scan.
5. Using a heap with the wrong root (a max-heap of everything, or a min-heap that keeps the worst hits).
6. A non-deterministic tie-break, which makes tests and caches flaky.
7. Quantizing without normalizing first, or with one global scale, which wastes precision.
8. Claiming "quantization is lossless" or "quantization ruins accuracy" without measuring recall on your own data.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| dot and norm | Basic math, and typed arrays accepted. |
| cosine 1 / 0 / -1 | The range of cosine. |
| zero vector | 0, not `NaN`. |
| normalize | Unit length; zeros stay zeros. |
| length mismatch | Errors instead of silent garbage. |
| top-k order | Best first, correct scores. |
| brute-force comparison | Ranking matches plain cosine; storage grows from a tiny capacity. |
| ties / k bounds | Stable tie-break; `k > size` and `k = 0`. |
| stored rows | Rows are normalized Float32; dimension checks. |
| batch | Several queries. |
| performance | 20k × 64 search is fast with a flat typed array. |
| quantize to ±127 | The exact quantization rule. |
| dequantize error | Error is bounded by half a step. |
| zero vector quantization | No `NaN`. |
| recallAtK | The metric itself. |
| int8 recall + memory | The actual trade-off: ≥ 0.9 recall@10 at under 30% of the memory. |
| int8 score | Scores stay close to the float cosine. |

## How to test

```bash
cd practice/ai
npm test -- 008
npx vitest 008                  # watch mode
npx vitest run 008 -t "L2"      # one level
npm run test:solution -- 008
```

## Follow-up questions to expect

- **"Cosine, dot product or Euclidean distance?"** Use what the embedding model was trained for. For normalized vectors, all three give the same ranking. For unnormalized vectors, dot product also rewards length, which some models use on purpose.
- **"How far does brute force scale?"** Further than people expect. Scanning a hundred thousand vectors is usually fast enough on one machine, especially with SIMD. Beyond that, or with tight latency targets, use an approximate index such as HNSW (question 010) or IVF (question 011).
- **"What about binary quantization?"** Keep only the sign of each value (1 bit) and compare with Hamming distance. It's 32 times smaller than float32 but loses more accuracy, so it's usually a first pass followed by re-scoring the top candidates with full vectors.
- **"What is product quantization?"** Split the vector into sub-vectors and replace each with the id of the nearest centroid from a small codebook. It compresses much more than int8 and is used with IVF in libraries like FAISS.
- **"How would you make this faster in Node?"** Process several queries per pass over the matrix (better cache use), use WebAssembly with SIMD, or move to a native library. The algorithm stays the same; only the inner loop changes.
- **"Recall is 0.9. Is that good enough?"** It depends on what happens next. If a re-ranker looks at the top 50 and you only need the top 5, recall@50 is what matters. Measure end-to-end answer quality, not just the index.
