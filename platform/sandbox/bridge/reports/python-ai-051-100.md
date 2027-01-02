# Python bridge report: ai/051–ai/100

Solutions: `ai/<q>/solutions/python/solution.py`. Every question requires L1–L3 for Python except 093 (L1, L2).
Counts come from a final re-run of `run-local.mjs` on all 50 questions (full test file; for 093 the L3 tests are counted but not required).

**Totals: 24 pass, 0 fail-solution, 26 fail-bridge.**

## Recurring bridge defects (referenced below)

- **[A] `throws` dropped:** `runtime/proxy.mjs:102` builds `bridgeSpec = { exports, types }` without `spec.throws`, so `mayThrow` in `client.mjs:30` is always empty. Void calls with plain arguments are sent without waiting for a reply. Their errors show up one call late ("An earlier call to X failed"), and any JS callback they run gets the protocol out of step ("bridge: unknown op None", `KeyError: 'h'`).
- **[B] Promise-returning methods without the `async` keyword run synchronously:** `proxy.mjs` checks for the `async` keyword, not for a `Promise<…>` return type. Any async JS callback they invoke is refused: "bridge: async callbacks are only available from async functions".
- **[C] Callbacks nested in objects are not typed:** `harness.py` `dec()` does not pass field types into dict and struct values, so async functions inside option objects or records arrive as sync callables. Awaiting them fails with "object X can't be used in 'await' expression".
- **[D] Python callables and objects can't be returned to JS:** functions, async generators, and instances of non-exported classes fall through to `__dict__` or `str()` encoding and arrive as `{}`, a snapshot dict without methods, or a string.
- **[E] Custom error classes:** `client.mjs:24` rebuilds errors only from the built-ins `{RangeError, TypeError, SyntaxError, ReferenceError, EvalError, URIError, Error}`, so `instanceof CustomError` never holds. Several "provided" error classes (ShapeError, SqlGuardError, QuotaError, CancelledError, GatewayError) are injected as plain non-Exception classes or are missing.
- **[F] Re-entrant calls:** a JS callback that calls back into Python objects while Python is waiting for that callback's reply gets the protocol out of step ("bridge: unknown op None").
- **[G] Known limits:** fake timers, AbortSignal, real concurrency observed by the test, and async iteration or streaming.

## Results

| question | status | affected levels | notes |
|---|---|---|---|
| 051-eval-regression-runner | pass | — | 15/15 |
| 052-confusion-matrix | pass | — | 17/17 |
| 053-softmax-sampling | fail-bridge | L2 | 20/21. Test: `L2 · temperature, top-k, top-p sampling > mulberry32 is deterministic per seed and returns values in [0, 1)`. Error: `TypeError: object is not a function` (at `Array.from({ length: 100 }, a)`). Diagnosis: [D], the returned Python closure arrives as `{}`. |
| 054-beam-search | pass | — | 18/18 |
| 055-attention | pass | — | 18/18 |
| 056-matrix-lib | fail-bridge | L1, L2, L3 | 12/17. Tests: `L1 › get and set reject out-of-range indices`, `L1 › rejects empty, ragged and wrong-length input with ShapeError`, `L2 › incompatible shapes throw ShapeError that names both shapes`, `L3 › layerNorm rejects gamma or beta of the wrong length`. Error: `AssertionError: expected error to be instance of ShapeError`. Diagnosis: [E], and harness.py does not define the "provided" ShapeError. Also `set(0,-1,1)` → `expected function to throw an error, but it didn't`, then `L1 › matmul and transpose` → `RangeError: An earlier call to set failed: index (0, -1) out of range for 2x2`. Diagnosis: [A]. `from` is a Python keyword; it is attached with `setattr(Matrix, "from", ...)`. |
| 057-linear-regression | pass | — | 14/14 |
| 058-logistic-regression | pass | — | 15/15 |
| 059-naive-bayes | pass | — | 16/16. The tokenizer uses `unicodedata` L/M/N to match JS `\p{L}\p{M}\p{N}`. |
| 060-kmeans | pass | — | 16/16 |
| 061-tfidf-vectorizer | pass | — | 16/16 |
| 062-minhash-lsh | pass | — | 15/15 |
| 063-simhash | fail-bridge | L1, L2, L3 | 10/14. Tests: `L1 fnv1a64 matches the reference values` → `AssertionError: expected 14695981039346655000 to be 14695981039346656037n // Object.is equality`; `L1 simhash of a single token is that token's hash; empty text is 0n` → `expected +0 to be 0n`; `L2 a one-word edit stays close; unrelated text is far` → `expected 7 to be less than or equal to 6`; `L3 works end to end on text` → `expected [] to deeply equal [ 'policy' ]`. Diagnosis: the harness returns Python ints without the `$big` encoding, and the client's `coerce` has no bigint case, so 64-bit values lose precision. The L2/L3 failures follow from that. |
| 064-levenshtein | pass | — | 14/14 |
| 065-ngram-lm | pass | — | 16/16 |
| 066-markov-generator | pass | — | 15/15 |
| 067-pii-redactor | pass | — | 14/14 |
| 068-prompt-injection-detector | fail-bridge | L1 | 14/15. Test: `L1 supports custom rules and threshold, and validates options`. Error: `Error: AttributeError: 'dict' object has no attribute 'finditer'`. Diagnosis: a JS RegExp (`/bypass/i`) is encoded by its enumerable keys, so Python receives `{}` and the source and flags are lost. |
| 069-guardrails-pipeline | fail-bridge | L1, L2, L3 | 7/14. Tests: `L1 runs input checks in order and reports each result` and `L2 a check that throws counts as a failure (fail closed), sync or async`. Result reason: `bridge: async callbacks are only available from async functions`. Diagnosis: [B] (`runInput`/`runOutput`). All 5 L3 timeout/parallel tests fail with errors such as `expected 'error' to be 'timeout'` and `expected false to be true`. Diagnosis: [G] plus [B]. |
| 070-moderation-filter | pass | — | 14/14 |
| 071-output-length-guard | pass | — | 15/15 |
| 072-streaming-backpressure | fail-bridge | L1, L2, L3 | 2/16. Tests such as `yields pushed items in order, then ends` → `RuntimeError: There is no current event loop in thread 'Thread-1'.`; `an empty stream ends immediately` → `StreamBuffer has no method [Symbol.asyncIterator] (or [symbol.async_iterator])`. Diagnosis: each sync call gets its own `asyncio.run`, so no event loop persists between calls. The proxy forwards `[Symbol.asyncIterator]` literally, and `CancelledError` is a non-Exception class ([E], [G]). |
| 073-async-iterator-utils | fail-bridge | L1, L2, L3 | 1/18. Typical error: `AssertionError: expected [ '<', 'a', 's', 'y', 'n', 'c', …(37) ] to deeply equal [ '0:a', '1:b' ]`. Also `expected undefined to be an instance of TimeoutError`. Diagnosis: [D] and [G]. A JS async iterable arrives as `{}`, and a Python async generator is returned as `str()`. |
| 074-tracing-spans | fail-bridge | L1, L2, L3 | 0/15. Errors: `TypeError: root.child is not a function`, `s.end is not a function`, `Error: AttributeError: 'dict' object has no attribute 'id'`. Diagnosis: [D]. `Span` is an interface, not an exported class, so the returned object becomes a dict snapshot without methods. |
| 075-observability-metrics | pass | — | 14/14 |
| 076-ab-prompt-experiment | fail-bridge | L2 | 13/15. Test: `outcomes from unexposed users are rejected` → `AssertionError: expected [Function] to throw an error`. The next test, `variants with no traffic show zeros`, then fails with `Error: An earlier call to recordOutcome failed: LookupError: user ghost was not exposed`. Diagnosis: [A]. |
| 077-feedback-store | pass | — | 13/13 |
| 078-document-loader | pass | — | 16/16 |
| 079-table-extractor | pass | — | 15/15 |
| 080-knowledge-graph | fail-bridge | L3 | 15/16. Test: `refuses an alias that already points somewhere else`. Error: `AssertionError: expected [Function] to throw an error`. Diagnosis: [A] (`addAlias` is void and deferred). |
| 081-entity-extractor | pass | — | 14/14. Offsets are in UTF-16 code units. |
| 082-intent-classifier | fail-bridge | L1, L2, L3 | 3/18 (18/18 when checked on a scratch copy of the bridge with [A][B][C] patched). First failure: `classifies to the nearest intent` → `An earlier call to addExample failed: error`; later tests → `bridge: unknown op None`, `KeyError: 'h'`. Diagnosis: [A]. `addExample` runs the JS `embed` callback but is sent without waiting for a reply. |
| 083-query-router-sql-rag | fail-bridge | L1, L2, L3 | 10/20. Tests: `rejects statements that are not SELECT` → `expected 'OK' to be 'NOT_SELECT'`; L2/L3 → `expected 'OTHER:exceptions must derive from BaseException' to be 'TABLE_NOT_ALLOWED'`. Diagnosis: [E] (SqlGuardError is injected as a plain class, so it can't be raised) plus [A]. |
| 084-function-schema-gen | pass | — | 15/15 |
| 085-context-packer | pass | — | 17/17 |
| 086-answer-grounding | pass | — | 15/15 |
| 087-job-queue-ingestion | fail-bridge | L1, L2, L3 | 4/17 (13/17 on the patched scratch copy). L2 → `bridge: async callbacks are only available from async functions`; L1 FIFO → `expected [] to deeply equal ['a','b','c']`. Diagnosis: [B] (`drain()`) plus [C] (`opts.process`). The remaining 4 tests need real concurrency ([G]), and `onProgress` returns an unsubscribe function ([D]): `off is not a function`. |
| 088-webhook-async-jobs | fail-bridge | L1, L2, L3 | 5/15 (14/15 on the patched scratch copy). Tests: `a finished job has its result` → `status: 'failed'`; `retries on 5xx…` → `bridge: async callbacks are only available from async functions`. Diagnosis: [B] (`wait()`) plus [C] (`opts.run`/`opts.deliver`). `cancel aborts the signal…` → `Cannot read properties of undefined (reading 'aborted')`. Diagnosis: [G] AbortSignal. |
| 089-multi-tenant-isolation | fail-bridge | L1, L2, L3 | 1/15. Tests: `each tenant only sees its own documents` → `s.forTenant(...).upsert is not a function`; `auditLog filters…` → `expected error to be instance of QuotaError`. Diagnosis: [D] (TenantHandle is not exported) plus [E]. A plain-Python copy of all 15 tests passes. |
| 090-prompt-versioning | fail-bridge | L1, L2, L3 | 10/15. 4 tests → `expected error to be instance of NotFoundError`. Diagnosis: [E]. `diff shows kept, removed and added lines` → `An earlier call to setLabel failed: Exception: invalid label: latest`. Diagnosis: [A]. |
| 091-llm-response-cache-stream | fail-bridge | L1, L2, L3 | 0/14. Test: `passes chunks through on the first call` → `expected ['<','a','s','y','n','c',…] to deeply equal ['Hel','lo','!']`. Diagnosis: [D] and [G]. The async generator is returned as `str()`, and a JS AsyncIterable can't be iterated from Python. A plain-Python asyncio copy of the tests passes. |
| 092-speculative-fallback | fail-bridge | L1, L2, L3 | 7/17. Most of L1/L2 and L3 `learns from completed runs and hedges sooner`. Errors: `TypeError: signal.addEventListener is not a function`, then `BothFailedError: both attempts failed`. Diagnosis: [G]. A Python-made signal is not a JS AbortSignal, and the tests use fake timers with requests in flight at the same time. |
| 093-conversation-summarizer | fail-bridge | L1, L2 | Required levels: L1 3/6, L2 1/5 (L3 is not required for Python and fails too). Tests: L1 `summarizes all but the last keepRecent turns once the limit is exceeded`, `never summarizes the most recent keepRecent turns, even when over the limit`, `keeps the turns if the summarizer fails`; L2 `merges fanout level-0 summaries into one level-1 summary`, `cascades up several levels and keeps oldest-first order`, `without fanout, summaries are never merged`, `serializes concurrent adds`. Error: `bridge: async callbacks are only available from async functions`. Diagnosis: [B] (`add(turn): Promise<void>` has no `async` keyword). |
| 094-doc-qa-eval-generator | pass | — | 16/16 |
| 095-regex-tokenizer-pretokenize | pass | — | 17/17. `\p{L}`/`\p{N}` classes are built from `unicodedata` at import. |
| 096-word-embeddings-cooccur | pass | — | 17/17 |
| 097-perceptron-nn | fail-bridge | L3 | 15/16. Test: `createRng is deterministic and in [0, 1)`. Error: `a is not a function`. Diagnosis: [D] (returned closure). |
| 098-gradient-check | fail-bridge | L3 | 12/16. Tests: `passes for a correct expression with every op`, `catches a broken graph: using .data turns a variable into a constant`, `flags the relu kink, where the numerical gradient is ambiguous`, `respects a custom tolerance and rejects empty input`. Error: `bridge: unknown op None`. Diagnosis: [F]. The JS `build` callback calls `a.mul(b)` on Python Values during the callback. |
| 099-agent-budget-guard | fail-bridge | L1, L2, L3 | 9/17. L1 `runs tools, feeds observations back, and finishes with the final answer` → `object str can't be used in 'await' expression`; L2 confirm tests → `object bool can't be used in 'await' expression`; L3 kill tests → `bridge: unknown op None` / `string indices must be integers`. Diagnosis: [C] (tools and `opts.confirm` arrive as sync callables) plus [F] (`ks.kill()` is called inside a callback). |
| 100-ai-gateway | fail-bridge | L1, L2, L3 | 1/18. Errors: `all providers failed (last: openai: bridge: async callbacks are only available from async functions)`, `compose(...) is not a function`, `next is not a function`, and missing `{status, code}` on the thrown errors. Diagnosis: [B] (`handle`), [D] (`compose`/`next` are Python functions), and [E] (GatewayError is a non-Exception class, and status/code are not carried over). |

## Notes

- Solutions that fail on the bridge were checked in plain Python against copies of the test scenarios, or on a patched scratch copy of the bridge. Nothing under `platform/` except this report was changed.
- Small Unicode differences no test covers: match offsets in 067/070 and the tie order in 096 differ from JS only for characters outside the BMP.
