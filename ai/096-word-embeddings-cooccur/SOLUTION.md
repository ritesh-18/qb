# 096 · Word Vectors from Co-occurrence: Solution and analysis

## Why interviewers ask this

- **It checks that "embedding" isn't magic to you.** An AI engineer calls embedding APIs every day. Interviewers want to know you understand what the numbers mean: a position in a space where distance tracks how words are used. That understanding helps you debug retrieval ("why did it match *those* documents?").
- **It's the bridge between classic NLP and modern models.** Levy and Goldberg showed in 2014 that word2vec's skip-gram with negative sampling is implicitly factorizing a shifted PMI matrix. PPMI + SVD is the count-based version of the same idea, and GloVe is also built on co-occurrence counts.
- **It's a good numeric-code exercise.** Matrices, logs, normalisation, a seeded random start, convergence, and floating-point tolerance in tests.

**What's expected from a 2-year AI engineer:** a correct, symmetric co-occurrence matrix (L1), PPMI with the formula right and an explanation of why it beats raw counts (L2), and a working power-iteration SVD with an honest discussion of its limits (L3). You don't need to derive SVD, but you should know what it gives you.

## The key idea

**"You shall know a word by the company it keeps"** (J. R. Firth, 1957). If `cat` and `dog` both appear next to `drinks`, `eats`, `chases` and `milk`, their rows in the co-occurrence matrix look alike, so they're similar.

Three steps, each fixing a problem with the one before:

```
counts             →  PPMI                       →  SVD (k dims)
"the" is next to      reweight: "how much more      compress |V| columns to k,
everything, so it     often than chance?"; "the"    merging contexts that behave
dominates             drops, "drinks~milk" rises    alike ("milk", "fish", "meat")
```

**PMI by hand** for the stream `a b a c`, window 1. The pairs are (a,b), (b,a), (a,c), so `C[a][b] = 2`, `C[a][c] = 1`, `C[b][a] = 2`, `C[c][a] = 1`, and `total = 6`.

```
PMI(a, b) = ln( (2/6) / ((3/6) · (2/6)) ) = ln 2 ≈ 0.69   (together twice as often as chance)
PMI(b, c) = 0, because they never co-occur
```

**Power iteration** finds the strongest direction of a matrix. Multiply a random vector by `MᵀM` again and again. The component along the top singular vector grows fastest, so after enough rounds the vector points that way. Then subtract that component (deflation) and repeat for the next one.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Vocab and counts | Deterministic vocab order; drop rare words before windowing; symmetric updates. |
| L2 | PPMI | Natural log; zero cells stay zero; clip negatives; optional `alpha` smoothing. |
| L3 | SVD, similarity, analogies | Power iteration with deflation and a seeded start; a sign convention; vectors = `U·√Σ`. |

**Why clip negative PMI?** A negative value says "these words appear together *less* than chance". With small corpora most of those estimates are noise from tiny counts, and the matrix becomes dense with unreliable numbers. Clipping to 0 keeps it sparse and stable.

**Why `alpha = 0.75`?** Plain PMI gives very high scores to rare contexts (one chance co-occurrence with a rare word looks hugely "surprising"). Raising context counts to 0.75 lifts rare contexts' probability a little, which lowers their inflated PMI. word2vec uses the same exponent in its negative sampling.

**Why a sign convention?** If `v` is a singular vector, so is `−v`. Without a rule, two runs can return vectors with flipped signs. Similarities still agree, but tests and caches break. Making the largest entry of `v` positive fixes it.

**Why `U·√Σ` and not `U·Σ`?** Both are used. Weighting by the full singular values lets the first dimension dominate cosine similarity. The square root is a common middle ground that tends to work better for similarity tasks.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Counting:

```ts
for (let i = 0; i < ids.length; i++) {
  for (let j = i + 1; j <= i + window && j < ids.length; j++) {
    C[ids[i]!]![ids[j]!]! += 1;
    C[ids[j]!]![ids[i]!]! += 1;
  }
}
```

PPMI:

```ts
return this.C.map((r, i) => r.map((c, j) => {
  if (c === 0) return 0;
  const pmi = Math.log((c / total) / ((rows[i]! / total) * (colPow[j]! / colPowSum)));
  return Math.max(0, pmi);
}));
```

Power iteration with deflation:

```ts
let v = Array.from({ length: cols }, () => rng() - 0.5);
for (let it = 0; it < iterations; it++) {
  const next = matTVec(m, matVec(m, v));      // (MᵀM) v
  const n = norm(next);
  if (n < 1e-12) break;
  v = next.map((x) => x / n);
}
const mv = matVec(m, v);
const sigma = norm(mv);
if (sigma < 1e-9) break;                       // nothing left: rank is lower than k
// ...sign fix, u = mv / sigma...
for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) m[i]![j]! -= sigma * u[i]! * v[j]!;
```

Analogy is plain vector arithmetic plus cosine, excluding the three input words (otherwise `king` is usually the nearest word to `king − man + woman`).

## Complexity

Let `n` be the number of tokens, `V` the vocab size, `w` the window, `k` the dimensions and `T` the iterations.

- **Counting:** O(n × w) time, O(V²) memory for a dense matrix. Real vocabularies (100k words) need a sparse matrix: most pairs never co-occur.
- **PPMI:** O(V²) here; O(nonzeros) with a sparse matrix.
- **topSingular:** O(k × T × V²) for dense matrix-vector products. Fine for toys. Real systems use randomized SVD or Lanczos on sparse matrices, or skip SVD and train word2vec or GloVe directly.
- **mostSimilar:** O(V × k) per query. For large vocabularies, use an approximate nearest-neighbour index (see questions 010 and 011).

## Common mistakes

1. **Updating only one direction** of the matrix, so `count(a, b) ≠ count(b, a)` and PPMI rows don't line up.
2. **Taking the log of 0** for empty cells, which gives `-Infinity` and then `NaN` everywhere.
3. **Windowing before removing rare words** when the spec says the opposite, or vice versa. Both are valid choices, but they give different counts; be explicit.
4. **Not normalising `v` each iteration,** so the numbers overflow or underflow to 0.
5. **Forgetting deflation,** so every "component" is the same top vector.
6. **An unseeded `Math.random()` start,** making results and tests non-deterministic.
7. **Including `a`, `b`, `c` in analogy candidates,** so the answer is almost always one of the inputs.
8. **Comparing floats with `toBe`** instead of `toBeCloseTo`.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| tokenize lowercases and keeps numbers | The input pipeline is predictable. |
| vocab order | Deterministic indices. |
| window 1 vs 2, symmetry | The counting loop is right at the boundary. |
| self-neighbour diagonal is 2 | Both symmetric updates land on the same cell. |
| minCount filtering before windowing | The stream is filtered first, so `a` and `b` become neighbours. |
| bad window, `matrix()` copy | Validation and encapsulation. |
| PMI formula on a hand-worked example | The exact formula, including `ln`. |
| no negatives; frequent words get lower weight | PPMI does its job on a real corpus. |
| alpha changes weights | Smoothing is wired in. |
| singular values 5 and 3 of a known matrix | Power iteration converges to the right answer. |
| full reconstruction | Deflation is correct for every component. |
| rank-deficient matrix stops early | No garbage components from a zero matrix. |
| cat≈dog, car≈truck, not cat≈car | The embeddings capture meaning on a toy corpus. |
| deterministic with a seed; errors | Reproducible and strict. |
| king − man + woman = queen | Analogy arithmetic and exclusion of inputs. |
| cosine edge cases | Zero vectors and length mismatch. |

## How to test

```bash
cd practice/ai
npm test -- 096
npx vitest 096                  # watch mode
npx vitest run 096 -t "L2"      # one level
npm run test:solution -- 096
```

## Follow-up questions to expect

- **"How is this different from the embeddings you get from an API?"** These are **static** word vectors: `bank` gets one vector whether it means a river bank or a money bank. Modern embedding models are transformers that produce **contextual** vectors for whole sentences, trained with contrastive objectives on huge datasets. The core intuition, similar usage means nearby vectors, is the same.
- **"Why cosine and not Euclidean distance?"** Frequent words have larger vectors. Cosine ignores length and compares direction, which tracks usage pattern rather than frequency. Many embedding APIs return unit vectors, where cosine and dot product are the same.
- **"How would you scale this to a real corpus?"** Sparse co-occurrence counts built in a streaming pass (or with MapReduce), a vocabulary cap, randomized SVD, or switch to word2vec/GloVe training, which never builds the full matrix.
- **"Do analogies really work?"** On curated benchmarks, often. They're fragile: results depend on excluding the input words, and many relations aren't linear. Treat them as a demonstration, not a product feature.
- **"What biases end up in these vectors?"** Whatever is in the text. Co-occurrence vectors trained on news learned associations like gender stereotypes for occupations (Bolukbasi et al., 2016). The same is true for modern embedding models, so evaluate retrieval for skewed results.
- **"Why does power iteration converge, and when is it slow?"** Each multiplication scales the component along singular vector `d` by `σ_d²`. The ratio `(σ₂/σ₁)²` sets the speed: when the top two singular values are close, convergence is slow. Block methods (iterating several vectors at once) and Lanczos handle that better.
