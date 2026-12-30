# 24 · LLM chat application at scale (ChatGPT-like)

**Asked at:** OpenAI, Anthropic, Google, Microsoft, Sarvam AI, Krutrim, startups building AI products, and any AI engineer or AI-platform role · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

You are building a chat product where users talk to a large language model (LLM). It must stream answers word by word, remember the conversation, let users come back to old chats, and serve lakhs of people at once. GPUs are expensive and scarce, so the system has to use them well.

This looks like a normal chat app, but the backend behaves very differently from a typical web service:

- **Requests are long and expensive.** One response can take 5 to 60 seconds and occupy GPU memory the whole time. A normal API call takes 50 ms.
- **The cost is in tokens.** A **token** is a piece of a word (roughly 3 to 4 English characters on average; Indian languages often use more tokens per word). Cost and latency scale with input tokens and output tokens.
- **Streaming** is required: users see the first words within a second or two.
- **Context grows.** Each new message includes the whole conversation so far, so long chats get slower and more expensive unless you manage them.
- **GPU capacity** is the bottleneck, so queueing, batching, rate limits and fair sharing matter.

The interviewer wants to see that you understand these differences and can design: the API and streaming path, conversation storage, context management, the inference layer (batching, KV cache, routing between model sizes), rate limiting by tokens, safety filters, and cost controls. You do not need to know GPU kernels. You do need to know the main ideas and why they matter.

## 1. Clarify requirements

### Questions to ask

| Question | Why it matters |
|---|---|
| Do we host our own models on our GPUs, or call a provider API (Anthropic, OpenAI, Google)? | Self-hosting means designing inference serving. Using an API means designing around their limits and cost. |
| How many users and how many concurrent chats? | Sets GPU or API capacity. |
| Free and paid tiers? Different models per tier? | Routing and quotas. |
| Features: file upload, web search, tools, images? | Each adds a pipeline. Start with text chat. |
| Context window size of the model? | Limits how much history fits. |
| Latency target: time to first token? | Users notice anything over about 2 seconds. |
| Data retention and privacy? Can we use chats for training? | Storage and compliance (India's DPDP Act, GDPR for EU users). |
| Languages? | Hindi, Tamil and others affect token counts and model choice. |

### Functional requirements

1. User sends a message in a conversation; the assistant's reply streams back token by token.
2. Conversations are saved; users can list, open, rename, delete and continue them.
3. User can stop a response mid-way, and regenerate it.
4. Multiple models: a fast cheap model and a large capable model. Paid users can choose.
5. Usage limits per tier (for example messages or tokens per 3 hours).
6. Safety: block clearly harmful requests and outputs according to policy.
7. Optional: system prompts or custom instructions per user, file attachments.

### Non-functional requirements

| Property | Target |
|---|---|
| Time to first token (TTFT) | Under 1 s at p50, under 3 s at p95 for the fast model. |
| Output speed | 30 to 100 tokens per second per stream, which reads faster than people read. |
| Availability | 99.9% for chat. Degrade to a smaller model rather than fail. |
| Durability | A saved conversation is never lost. |
| Cost efficiency | High GPU utilisation; caching wherever possible. |
| Fairness | One heavy user cannot starve others. |
| Privacy | Conversations isolated per user, encrypted at rest. |

### Out of scope

- Training or fine-tuning models.
- Image and voice generation (mention as extensions).
- Detailed RAG over company documents (see design 25).

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**. GPU throughput depends heavily on model size, hardware and serving software, so treat these as illustrative only.

### Users and messages

- 1 crore (10 million) daily active users.
- Each sends 10 messages per day = 10 crore messages per day.
- Average: 10^8 / 86,400 ≈ **1,160 messages per second**.
- Peak (evening IST and US daytime overlapping for a global product): 3 times ≈ **3,500 messages per second**.

### Tokens per message

- Average user message: 100 tokens.
- Average conversation history sent with it: 1,400 tokens (grows with conversation length).
- System prompt: 500 tokens.
- So **input ≈ 2,000 tokens** per request.
- Average output: **400 tokens**.

### Token throughput needed at peak

- Input (prefill): 3,500 × 2,000 = **70 lakh (7 million) input tokens per second**.
- Output (decode): 3,500 × 400 = **14 lakh (1.4 million) output tokens per second**.

### Concurrency

- If output streams at 50 tokens/s, a 400-token answer takes 8 s, plus 1 s for the first token, about 9 s.
- Concurrent streams at peak ≈ 3,500 × 9 ≈ **31,500 active generations**.
- Open SSE or WebSocket connections are higher, because users keep the page open: assume 10 lakh open connections.

### GPU estimate (illustrative)

- Assume one GPU serving a mid-size model with continuous batching produces about 2,000 output tokens per second across all its streams, and handles prefill alongside. (A pure assumption; real numbers vary by more than 10 times across models and setups.)
- 14 lakh / 2,000 ≈ **700 GPUs** for decode, plus headroom for prefill and peaks, say 1,000 to 1,200 GPUs. A large model would need several times more.
- This explains why routing simple requests to a small model and caching prompts matter so much: they cut GPU count directly.

### Storage

- Each message stored with metadata: average 2 KB (text plus ids, token counts, model, timestamps).
- 10 crore messages per day × 2 KB × 2 (user + assistant) = **400 GB per day**, about 146 TB per year before compression.

## 3. API design

### Send a message (streaming)

```
POST /v1/conversations/{conversationId}/messages
Headers: Authorization: Bearer ...; Accept: text/event-stream
Body:
{
  "content": "Explain UPI settlement in simple words",
  "model": "fast" | "large",
  "parentMessageId": "m_118",        // supports branching and regenerate
  "clientMessageId": "c_5521"        // idempotency for retries
}
```

Response: **Server-Sent Events (SSE)**, a simple one-way stream over HTTP:

```
event: message_start
data: {"messageId":"m_119","model":"fast-v3"}

event: delta
data: {"text":"UPI settlement"}

event: delta
data: {"text":" happens in batches"}

...

event: message_end
data: {"stopReason":"end_turn","usage":{"inputTokens":2012,"outputTokens":388}}
```

Errors mid-stream come as `event: error` with a code (`rate_limited`, `overloaded`, `content_filtered`).

### Other endpoints

```
POST   /v1/conversations                       -> { "conversationId": "cv_1" }
GET    /v1/conversations?cursor=...&limit=20  -> list with titles, updatedAt
GET    /v1/conversations/{id}/messages         -> message tree
PATCH  /v1/conversations/{id}                  { "title": "UPI notes" }
DELETE /v1/conversations/{id}
POST   /v1/messages/{messageId}/stop           -> stop generation
POST   /v1/messages/{messageId}/regenerate     -> new sibling message, streamed
POST   /v1/messages/{messageId}/feedback       { "rating": "up" | "down", "comment": "..." }
GET    /v1/usage                               -> remaining quota for the tier
```

### Why SSE and not WebSocket?

The stream is one-way (server to client), SSE works over plain HTTP, passes through most proxies and load balancers, and reconnects easily. Stop is a separate POST. WebSockets are fine too, but add complexity we do not need.

## 4. Data model

### Conversations and messages (sharded by user)

**conversations**

| Column | Notes |
|---|---|
| user_id | Shard / partition key |
| conversation_id | |
| title | Generated after the first exchange by a small model |
| model_default | |
| created_at, updated_at | Index on (user_id, updated_at) for the sidebar list |
| summary | Rolling summary of older turns (see deep dive 2) |
| is_deleted | |

**messages**

| Column | Notes |
|---|---|
| conversation_id | Partition key |
| message_id | Time-ordered id (like a ULID) as clustering key |
| parent_message_id | Messages form a tree: regenerate creates a sibling, editing creates a branch |
| role | user, assistant, system, tool |
| content | Text; large attachments stored in object storage with a reference |
| model, input_tokens, output_tokens | For billing and analytics |
| status | streaming, complete, stopped, error, filtered |
| created_at | |

**Database choice:** a horizontally scalable store with good per-partition range reads: Cassandra, ScyllaDB, DynamoDB, or sharded PostgreSQL. Access patterns are simple: "list my conversations" and "load all messages of a conversation". Strong transactions across conversations are not needed.

**usage_counters** (Redis): per user per window: tokens used, messages used. Durable usage records go to an analytics store for billing.

**Object storage:** attachments, exported chats.

**Analytics and feedback:** an event stream (Kafka) to a data warehouse.

## 5. High-level architecture

```mermaid
flowchart LR
    U[Web / mobile client] -->|HTTPS + SSE| EDGE[CDN / edge + WAF]
    EDGE --> GW[API gateway: auth, request rate limit]
    GW --> CHAT[Chat orchestrator service]
    CHAT --> CONV[(Conversation store)]
    CHAT --> QUOTA[(Redis: token quotas, concurrency)]
    CHAT --> SAFE_IN[Input safety classifier]
    CHAT --> CTX[Context builder: history, summary, system prompt]
    CTX --> ROUTER[Model router]
    ROUTER --> Q[Per-model request queues with priority]
    Q --> INF1[Inference cluster: fast model<br/>continuous batching, KV cache]
    Q --> INF2[Inference cluster: large model]
    ROUTER -.fallback.-> EXT[External provider API]
    INF1 -->|token stream| CHAT
    INF2 -->|token stream| CHAT
    CHAT --> SAFE_OUT[Output safety check, streaming]
    CHAT --> KF[[Kafka: usage, feedback, logs]]
    KF --> BILL[Billing and analytics]
    KF --> EVAL[Quality monitoring]
```

### Flow: one message

1. **Gateway**: authenticates, applies a simple request rate limit (for example 20 requests per minute per user) to block abuse.
2. **Orchestrator** checks the user's **token quota** and **concurrency limit** in Redis (for example free users: 1 generation at a time). If exceeded, return a clear error with when the limit resets.
3. It saves the user message (status complete) and creates an assistant message row with status `streaming`.
4. **Input safety**: a small, fast classifier checks the message. Clearly disallowed content is refused with a short explanation. This takes tens of milliseconds.
5. **Context builder** assembles the prompt: system prompt + user's custom instructions + conversation summary + recent messages + the new message, trimmed to fit the model's context window and a cost budget (deep dive 2).
6. **Router** picks the model (user choice, tier, request difficulty, current load) and puts the request on that model's queue with a priority (paid above free).
7. An **inference server** takes it into its running batch. First it runs **prefill** (processes all input tokens at once and builds the KV cache), then **decode** (generates one token at a time, streaming each back).
8. The orchestrator relays tokens to the client over SSE as they arrive, and runs **streaming output checks** on accumulated text every few sentences.
9. At the end, it saves the full assistant message, token counts, and publishes a usage event. It updates the conversation's `updated_at` and, for the first exchange, asks a small model to generate a title.

### Flow: stop

The client calls `/stop`. The orchestrator signals the inference server to cancel that sequence (freeing its batch slot and KV cache), saves the partial text with status `stopped`, and charges only tokens generated so far.

## 6. Deep dives

### Deep dive 1: inference serving and GPU efficiency

How an LLM generates text, in two phases:

- **Prefill:** the model reads all input tokens in parallel. This is compute-heavy but fast per token. It determines **time to first token**.
- **Decode:** the model generates one token at a time. Each step needs the **KV cache**, the stored attention keys and values for every previous token. Decode is limited by GPU **memory bandwidth**, and each sequence's KV cache takes GPU memory that grows with its length.

Key techniques (from serving systems like vLLM, TensorRT-LLM and Hugging Face TGI):

| Technique | What it does | Why it matters |
|---|---|---|
| **Continuous batching** | New requests join the running batch at any decode step; finished ones leave immediately. | Static batches wait for the slowest request. Continuous batching keeps the GPU busy and multiplies throughput. |
| **Paged KV cache** (PagedAttention in vLLM) | Stores KV cache in fixed-size blocks, like OS memory pages, instead of one big contiguous chunk per request. | Less wasted memory, so more concurrent sequences per GPU. |
| **Prefix caching** | Reuses the KV cache for identical prompt prefixes (same system prompt, same earlier turns). | Skips recomputing prefill for shared parts. Big win since every request starts with the same system prompt. |
| **Quantisation** | Stores weights in 8-bit or 4-bit instead of 16-bit. | Smaller memory, faster, slight quality loss. |
| **Speculative decoding** | A small draft model proposes several tokens; the big model verifies them in one step. | Faster decode when guesses are usually right. |
| **Tensor parallelism** | Splits a big model across several GPUs. | Needed when a model does not fit on one GPU. |
| **Prefill/decode separation** | Runs prefill and decode on different GPU pools. | Long prompts do not stall decoding for everyone else. |

**Scheduling.** The inference server has a limited number of KV cache blocks. Admission control: accept a new sequence only if enough blocks are free for its prompt plus expected output. If memory runs out mid-generation, **preempt** a low-priority sequence (pause it and free its blocks, recompute later). Paid-tier requests get priority.

**Routing to replicas.** With prefix caching, it helps to send requests from the same conversation to the same replica, so its cached prefix is reused. Use **consistent hashing on conversation id**, with load-aware fallback when that replica is busy.

**What I'd choose:** an existing serving engine (vLLM or similar) with continuous batching, paged KV cache and prefix caching, behind per-model queues, with conversation-affinity routing. Interviewers expect you to use these, not build them.

### Deep dive 2: context management

Every turn sends the conversation history. A chat with 50 turns might be 30,000 tokens. Problems: it costs more, it is slower (prefill time), and it may exceed the model's context window.

Strategies:

1. **Sliding window:** keep the last N turns that fit in a token budget (say 8,000 tokens). Simple, but the model forgets early details.
2. **Rolling summary:** when history exceeds the budget, a small model summarises older turns into a few hundred tokens, stored in `conversations.summary`. The prompt becomes: system + summary + recent turns. Update the summary every few turns, in the background.
3. **Retrieval memory:** embed past messages (turn them into vectors) and retrieve only the ones relevant to the new question. Useful for very long conversations or cross-conversation memory, with user consent.
4. **Prefix caching friendliness:** keep the start of the prompt stable (system prompt, then summary) so cache hits are common. Changing the summary every turn breaks caching, so update it in larger steps.

Token counting: use the model's actual tokenizer to count tokens before sending. Character-count estimates are off, especially for Hindi or Tamil text, where one word may be several tokens.

**What I'd choose:** budgeted sliding window plus rolling summary, with the summary updated every 10 turns or so, and retrieval memory as an opt-in feature.

### Deep dive 3: rate limiting, quotas and fairness by tokens

A request count limit is not enough: one request with a 1-lakh-token document costs as much as hundreds of short ones.

Layers:

| Layer | Limit | Purpose |
|---|---|---|
| Gateway | Requests per minute per user and per IP | Stop abuse and scripts |
| Concurrency | Active generations per user (free 1, paid 3) | Prevent one user holding many GPU slots |
| Token quota | Input + output tokens per rolling window per user (for example per 3 hours) | Fair use and cost control |
| Per model | Global tokens per second budget for each model | Protect the cluster; shed load before it collapses |
| Org / API keys | Tokens per minute per API key | For an API product |

Implementation: Redis counters per user per window. Before a request, **reserve** an estimate (input tokens + max output tokens); after it finishes, **adjust** to actual usage. This prevents a burst of parallel requests from overshooting the quota.

**Load shedding:** if a model's queue wait goes above a threshold (say 10 seconds), stop accepting free-tier requests for that model, or route them to the smaller model with a notice ("high demand, using the faster model"). Better than everyone timing out.

### Deep dive 4: model routing, fallback and cost

Not every question needs the biggest model. "Translate this sentence" or "what is 15% of 2,400" can go to a small model.

**Router inputs:** user's selected model, tier, a quick difficulty estimate (a small classifier or simple rules: length, presence of code, attachments), current queue lengths, and cost budget.

**Fallback chain:** large model cluster overloaded → try another region's cluster → fall back to a smaller model with a notice → as a last resort, an external provider API with the same request (if policy and privacy rules allow).

**Caching responses:** exact-match caching of full responses rarely hits for chat, because each conversation is different. It helps for common one-shot prompts ("suggested starter questions") and for title generation. **Semantic caching** (reuse an answer for a similar question) is risky for chat quality and personalisation; use only for clearly generic content.

**Cost tracking:** every response records input and output tokens and the model. Dashboards show cost per user, per tier and per feature, so product decisions (free tier limits, default model) are grounded in numbers.

## 7. Scaling and bottlenecks

**GPUs are the main bottleneck.** Levers in order of impact: route to smaller models, prefix caching, continuous batching, quantisation, trimming context, limiting max output tokens per tier.

**Autoscaling GPUs** is slow: starting a server and loading model weights can take minutes. Keep a warm pool, scale on queue depth and predicted traffic (daily patterns are predictable), and shed load during sudden spikes.

**Streaming connections.** Lakhs of open SSE connections need gateways that handle many idle connections cheaply (async servers). Set timeouts and heartbeats (a comment line every 15 s) so proxies do not drop idle streams.

**Orchestrator** is stateless apart from the in-flight stream; scale horizontally. If an orchestrator dies mid-stream, the client reconnects and fetches the saved partial message (see section 8).

**Conversation store.** Partition by user id or conversation id. Writes: two messages per exchange plus streaming status updates. Do not write to the DB on every token; buffer and write the final message (optionally checkpoint every few seconds for long answers).

**Multi-region.** Put inference clusters in several regions. Route users to the nearest region with capacity. Conversation data stays in the user's home region for privacy and residency rules; the orchestrator in another region can still call it.

## 8. Reliability and failure handling

| Failure | What the user sees | Handling |
|---|---|---|
| GPU server crashes mid-generation | Stream stops | Orchestrator detects the broken inference stream, retries on another replica from the start (or continues from partial text as a new prefill), and tells the client to replace or continue the text. |
| Orchestrator dies | SSE connection drops | Client reconnects; GET the message by id; if still generating elsewhere, resume the stream; if lost, show partial text with "Regenerate". |
| Model cluster overloaded | Slow first token | Queue with priority; shed free tier; fall back to smaller model with notice. |
| Conversation DB slow | Cannot load history | Serve the current turn with a cached recent history; queue the writes. |
| Safety classifier down | Risky | Fail closed for the strictest categories (block or delay), fail open with logging for low-risk ones, according to policy. |
| Model starts producing bad output after a deploy | Quality drop | Canary new model versions to a small percentage of traffic; monitor thumbs-down rate and automated evals; roll back fast. |
| External provider outage | Fallback fails | Circuit breaker; serve from own models only; clear status page. |

**Idempotency:** `clientMessageId` ensures that if the client retries a send after a network error, it does not create two user messages and two generations.

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Streaming transport | SSE | WebSocket | One-way, simpler, proxy friendly |
| Models | Self-hosted with serving engine | Provider API only | Control and cost at scale; API is faster to start and avoids GPU operations |
| Batching | Continuous batching | Static batching | Much higher GPU utilisation |
| Context | Window + rolling summary | Send full history | Cost and latency grow without limit otherwise |
| Rate limits | Token-based + concurrency | Request-based only | Tokens reflect real cost |
| Routing | Conversation affinity + load aware | Random | Prefix cache hits |
| Storage | Partitioned NoSQL / sharded SQL | Single SQL DB | Volume and simple access patterns |
| Safety | Separate input and output classifiers | Rely on model alone | Defence in depth; auditable policy |

## 10. Follow-up questions

**1. How do you reduce time to first token?**
Shorter prompts (trim history, summaries), prefix caching for the system prompt and earlier turns, routing to a replica that already has the conversation's prefix cached, separating prefill from decode so long prompts do not wait behind decodes, smaller models for simple queries, and keeping queues short with priority and load shedding.

**2. How would you add tool use, like web search or a calculator?**
The model outputs a structured tool call instead of text. The orchestrator executes the tool (with timeouts and sandboxing), adds the result as a tool message, and calls the model again. Stream status to the user ("Searching..."). Limit the number of tool rounds per message. Charge tokens for all rounds.

**3. How do you handle a user uploading a 200-page PDF?**
Extract text, count tokens. If it fits the context and the user's quota, include it. If not, chunk and embed it, then retrieve relevant chunks per question (RAG, see design 25). Store the file in object storage and the extracted text separately so it is not re-processed each turn.

**4. How do you evaluate quality in production?**
Thumbs up/down rates, regeneration rate, conversation abandonment, automated evals on a fixed test set before each deploy, LLM-as-judge on sampled traffic (with privacy controls), and A/B tests for model or prompt changes.

**5. How do you keep costs under control for a free tier?**
Default free users to the small model, cap max output tokens, token quotas per window, aggressive context trimming, and prefix caching. Track cost per active user and adjust limits based on data.

**6. How do you protect against prompt injection?**
Treat content from tools, web pages and files as data, not instructions. Keep the system prompt separate and use the model's structured message roles. Limit what tools can do (least privilege) and require confirmation for risky actions. Monitor for known patterns. No single defence is complete, so layer them.

**7. What happens if the user closes the tab mid-response?**
Choice: keep generating and save the full answer (user sees it when they return), or cancel to save GPU. A common approach is to continue for paid users and short remaining outputs, and cancel when the connection has been gone for some seconds on free tiers. Either way, save what was generated.

**8. How do you support many languages, like Hindi and Tamil?**
Pick models trained well on those languages. Count tokens with the real tokenizer, since Indic scripts often need more tokens per word, which affects cost and context limits. Safety classifiers must also support those languages. Test quality per language.

## 11. Common mistakes

- Designing it like a normal REST API with a 30-second timeout and no streaming.
- Ignoring tokens: rate limiting by requests only, and no cost estimate.
- Sending the full history every turn with no plan for long conversations.
- Treating GPUs like CPUs: assuming fast autoscaling and one request per GPU.
- Not knowing about batching and KV cache at all. You do not need depth, but you need the idea.
- Writing to the database on every token.
- No fallback when the big model is overloaded.
- Forgetting safety, privacy and data retention.
- Inventing precise GPU throughput numbers as facts. Label them as assumptions.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0 to 5 | Clarify: self-hosted vs API, users, tiers, models, features, latency targets, privacy. |
| 5 to 10 | Estimates: messages per second, input and output tokens, concurrent generations, illustrative GPU count, storage. |
| 10 to 14 | APIs: streaming send with SSE events, conversations CRUD, stop, regenerate. |
| 14 to 17 | Data model: conversations, message tree, usage counters. |
| 17 to 25 | Architecture: gateway, orchestrator, quotas, safety, context builder, router, queues, inference clusters. Walk one message end to end. |
| 25 to 37 | Deep dives: inference serving (prefill/decode, continuous batching, KV and prefix cache) 5 min; context management 3 min; token-based limits and load shedding 2 min; routing and fallback 2 min. |
| 37 to 42 | Scaling GPUs, multi-region, failure table. |
| 42 to 45 | Trade-offs and follow-ups. |

## Practise it

1. Redo the token estimates for an Indian-language assistant: 50 lakh daily users, 6 messages each, 3,000 input and 300 output tokens per message. How many output tokens per second at a 3x peak?
2. Explain prefill vs decode and continuous batching to a friend in 2 minutes, without jargon.
3. Write out the exact prompt layout you would build for turn 40 of a long conversation (system, instructions, summary, recent turns, new message) with token budgets for each part.
4. Design the Redis keys and the reserve-then-adjust logic for a "50,000 tokens per 3 hours" quota.
5. Walk through what the user sees, step by step, when the GPU server crashes after 200 tokens of a 600-token answer.
6. Do a timed mock. At minute 30, have your partner ask "we have to cut GPU cost by 40% next quarter, what do you do?" and answer with a ranked list.
