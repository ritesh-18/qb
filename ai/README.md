# AI engineer practice (2 years' experience)

100 coding questions for AI engineer roles at about 2 years' experience. Everything is pure TypeScript with no AI libraries: you build the token counters, vector stores, agents and eval tools yourself, with mock LLMs. Each one has three levels, and tests that check your code.

## Set up once

```bash
cd practice/ai
npm install
```

## How each question works

```
001-bpe-token-counter/
  README.md            the problem: L1, then L2 and L3 follow-ups
  src/index.ts         YOUR code goes here (starts as stubs that throw "TODO")
  tests/index.test.ts  tests for L1, L2 and L3
  solution/index.ts    a reference solution
  SOLUTION.md          deep analysis: why it's asked, the key idea, trade-offs, mistakes, follow-ups
```

1. Read `README.md` and write your code in `src/index.ts`.
2. Run the tests. They all fail at first, because the stubs throw "TODO".
3. Work level by level until L1, then L2, then L3 pass.
4. Read `SOLUTION.md`, even when your tests pass. It covers what the interviewer asks next.

## Commands

| What | Command |
| --- | --- |
| Test one question (your code) | `npm test -- 001` |
| Watch mode (re-runs when you save) | `npx vitest 001` |
| Test one level only | `npx vitest run 001 -t "L1"` |
| Test the reference solution | `npm run test:solution -- 001` |
| Test every question | `npm test` |
| Type-check everything | `npm run typecheck` |

`npm run test:solution` runs the same tests against `solution/` instead of `src/`. That proves the tests are correct, and it's handy for comparing behaviour when you're stuck.

## Suggested way to practise

- **Interview mode:** give yourself 45 minutes. Aim for L1 in 15 to 20 minutes, then talk through L2 and L3 out loud as you build them.
- Don't open `solution/` until you've tried. Read `SOLUTION.md` afterwards.
- To redo a question later, save the starters first. Run `git init && git add . && git commit -m "starters"` once in the `practice` folder. Then `git checkout -- ai/001-bpe-token-counter/src` brings back that question's starter.

## Questions

<!-- QUESTIONS -->

### Tokens and text processing

| # | Question |
| --- | --- |
| 001 | [Token counter (BPE)](./001-bpe-token-counter/README.md) |
| 002 | [Token estimator and budget checker](./002-char-token-estimator/README.md) |
| 003 | [Fixed-size chunker with overlap](./003-text-chunker-fixed/README.md) |
| 004 | [Recursive text splitter](./004-recursive-splitter/README.md) |
| 005 | [Markdown-aware chunker](./005-markdown-chunker/README.md) |
| 006 | [Sentence splitter](./006-sentence-splitter/README.md) |
| 007 | [Text normalizer for ingestion](./007-text-normalizer/README.md) |

### Vectors and search

| # | Question |
| --- | --- |
| 008 | [Vector math library](./008-cosine-similarity/README.md) |
| 009 | [In-memory vector store](./009-in-memory-vector-store/README.md) |
| 010 | [Approximate nearest neighbour (HNSW-lite)](./010-hnsw-lite/README.md) |
| 011 | [IVF index with k-means](./011-ivf-index/README.md) |
| 012 | [BM25 keyword search](./012-bm25-search/README.md) |
| 013 | [Hybrid search with RRF](./013-hybrid-search-rrf/README.md) |
| 014 | [MMR re-ranking](./014-mmr-diversity/README.md) |
| 015 | [Re-ranking pipeline](./015-reranker-pipeline/README.md) |

### RAG

| # | Question |
| --- | --- |
| 016 | [End-to-end RAG pipeline (mock LLM)](./016-rag-pipeline/README.md) |
| 017 | [Citation verifier](./017-citation-verifier/README.md) |
| 018 | [Query rewriting and expansion](./018-query-rewriter/README.md) |
| 019 | [Metadata filter DSL](./019-metadata-filter-engine/README.md) |
| 020 | [Incremental ingestion and re-indexing](./020-incremental-ingestion/README.md) |

### Prompts, chat and structured output

| # | Question |
| --- | --- |
| 021 | [Prompt template engine](./021-prompt-template/README.md) |
| 022 | [Few-shot example selector](./022-few-shot-selector/README.md) |
| 023 | [Chat memory buffer](./023-chat-history-truncation/README.md) |
| 024 | [Conversation branching](./024-conversation-tree/README.md) |
| 025 | [Server-sent events parser](./025-sse-stream-parser/README.md) |
| 026 | [Streaming partial JSON parser](./026-partial-json-parser/README.md) |
| 027 | [LLM JSON output repair](./027-json-repair/README.md) |
| 028 | [Structured output validator](./028-structured-output-validator/README.md) |

### Tools and agents

| # | Question |
| --- | --- |
| 029 | [Tool registry with JSON schemas](./029-tool-registry/README.md) |
| 030 | [Tool-calling agent loop](./030-tool-calling-loop/README.md) |
| 031 | [Streaming tool-call delta aggregator](./031-streaming-tool-call-aggregator/README.md) |
| 032 | [ReAct output parser](./032-react-parser/README.md) |
| 033 | [Mini LangGraph: state graph](./033-state-graph/README.md) |
| 034 | [Interrupts and approvals](./034-human-in-the-loop/README.md) |
| 035 | [Plan-and-execute agent](./035-plan-and-execute/README.md) |
| 036 | [Supervisor multi-agent router](./036-multi-agent-supervisor/README.md) |
| 037 | [Long-term agent memory](./037-agent-memory/README.md) |
| 038 | [MCP-style JSON-RPC server/client](./038-mcp-jsonrpc/README.md) |

### LLM infrastructure: reliability and cost

| # | Question |
| --- | --- |
| 039 | [Resilient LLM client](./039-llm-client-retry/README.md) |
| 040 | [RPM and TPM limiter](./040-rate-limiter-rpm-tpm/README.md) |
| 041 | [LLM/embedding request batcher](./041-llm-request-batcher/README.md) |
| 042 | [Semantic cache](./042-semantic-cache/README.md) |
| 043 | [Embedding cache](./043-embedding-cache/README.md) |
| 044 | [Model router](./044-model-router/README.md) |
| 045 | [Token cost tracker](./045-cost-tracker/README.md) |
| 046 | [Prompt caching planner](./046-prompt-cache-key/README.md) |

### Evaluation

| # | Question |
| --- | --- |
| 047 | [Eval metrics: exact match and F1](./047-eval-exact-f1/README.md) |
| 048 | [ROUGE-L and BLEU](./048-eval-rouge-bleu/README.md) |
| 049 | [Retrieval metrics](./049-retrieval-metrics/README.md) |
| 050 | [LLM-as-judge harness](./050-llm-judge-harness/README.md) |
| 051 | [Eval regression runner](./051-eval-regression-runner/README.md) |
| 052 | [Classification metrics](./052-confusion-matrix/README.md) |

### ML and LLM internals from scratch

| # | Question |
| --- | --- |
| 053 | [Logits sampling](./053-softmax-sampling/README.md) |
| 054 | [Beam search decoder](./054-beam-search/README.md) |
| 055 | [Scaled dot-product attention](./055-attention/README.md) |
| 056 | [Small tensor/matrix library](./056-matrix-lib/README.md) |
| 057 | [Linear regression from scratch](./057-linear-regression/README.md) |
| 058 | [Logistic regression](./058-logistic-regression/README.md) |
| 059 | [Naive Bayes text classifier](./059-naive-bayes/README.md) |
| 060 | [K-means clustering](./060-kmeans/README.md) |
| 061 | [TF-IDF vectorizer](./061-tfidf-vectorizer/README.md) |
| 062 | [Near-duplicate detection (MinHash + LSH)](./062-minhash-lsh/README.md) |
| 063 | [SimHash dedupe](./063-simhash/README.md) |
| 064 | [Edit distance utilities](./064-levenshtein/README.md) |
| 065 | [N-gram language model](./065-ngram-lm/README.md) |
| 066 | [Markov text generator](./066-markov-generator/README.md) |

### Safety and guardrails

| # | Question |
| --- | --- |
| 067 | [PII redaction](./067-pii-redactor/README.md) |
| 068 | [Prompt injection heuristics](./068-prompt-injection-detector/README.md) |
| 069 | [Guardrails pipeline](./069-guardrails-pipeline/README.md) |
| 070 | [Moderation filter](./070-moderation-filter/README.md) |
| 071 | [Output post-processing](./071-output-length-guard/README.md) |

### Streaming and observability

| # | Question |
| --- | --- |
| 072 | [Streaming token buffer with backpressure](./072-streaming-backpressure/README.md) |
| 073 | [Async iterator utilities for streams](./073-async-iterator-utils/README.md) |
| 074 | [LLM tracing spans](./074-tracing-spans/README.md) |
| 075 | [LLM metrics aggregator](./075-observability-metrics/README.md) |
| 076 | [Prompt A/B experiment](./076-ab-prompt-experiment/README.md) |
| 077 | [User feedback loop](./077-feedback-store/README.md) |

### Data and knowledge

| # | Question |
| --- | --- |
| 078 | [Document loaders](./078-document-loader/README.md) |
| 079 | [Table to text for RAG](./079-table-extractor/README.md) |
| 080 | [Knowledge graph triples](./080-knowledge-graph/README.md) |
| 081 | [Rule-based entity extraction](./081-entity-extractor/README.md) |
| 082 | [Intent classifier (embedding kNN)](./082-intent-classifier/README.md) |
| 083 | [Text-to-SQL guard](./083-query-router-sql-rag/README.md) |
| 084 | [Function schema generator](./084-function-schema-gen/README.md) |
| 085 | [Context packer](./085-context-packer/README.md) |
| 086 | [Grounding checker](./086-answer-grounding/README.md) |

### Production systems

| # | Question |
| --- | --- |
| 087 | [Ingestion job queue](./087-job-queue-ingestion/README.md) |
| 088 | [Async LLM job API](./088-webhook-async-jobs/README.md) |
| 089 | [Multi-tenant RAG isolation](./089-multi-tenant-isolation/README.md) |
| 090 | [Prompt registry with versions](./090-prompt-versioning/README.md) |
| 091 | [Streaming response cache](./091-llm-response-cache-stream/README.md) |
| 092 | [Hedged requests](./092-speculative-fallback/README.md) |
| 093 | [Rolling summarizer scheduler](./093-conversation-summarizer/README.md) |
| 094 | [Synthetic eval set generator](./094-doc-qa-eval-generator/README.md) |
| 095 | [Pre-tokenizer (GPT-style regex)](./095-regex-tokenizer-pretokenize/README.md) |
| 096 | [Word vectors from co-occurrence](./096-word-embeddings-cooccur/README.md) |
| 097 | [Tiny neural network](./097-perceptron-nn/README.md) |
| 098 | [Autograd mini](./098-gradient-check/README.md) |
| 099 | [Agent budget and safety guard](./099-agent-budget-guard/README.md) |
| 100 | [AI gateway (capstone)](./100-ai-gateway/README.md) |

<!-- /QUESTIONS -->
