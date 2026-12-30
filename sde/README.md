# SDE-2 practice: backend, system design and LLD

110 coding questions (100 core plus 10 extra on concurrency) for SDE-2 (level 1) backend roles. Each one has three levels, and tests that check your code.

## Set up once

```bash
cd practice/sde
npm install
```

## How each question works

```
001-lru-cache/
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
- To redo a question later, save the starters first. Run `git init && git add . && git commit -m "starters"` once in the `practice` folder. Then `git checkout -- sde/001-lru-cache/src` brings back that question's starter.

## Questions

<!-- QUESTIONS -->

### Caching

| # | Question |
| --- | --- |
| 001 | [LRU Cache](./001-lru-cache/README.md) |
| 002 | [LFU Cache](./002-lfu-cache/README.md) |
| 003 | [Cache-aside with stampede protection](./003-ttl-cache-stampede/README.md) |
| 004 | [Write-behind cache](./004-write-behind-cache/README.md) |

### Rate limiting

| # | Question |
| --- | --- |
| 005 | [Token bucket rate limiter](./005-token-bucket-rate-limiter/README.md) |
| 006 | [Sliding window rate limiter](./006-sliding-window-rate-limiter/README.md) |
| 007 | [Leaky bucket request shaper](./007-leaky-bucket-queue/README.md) |

### Distributed basics and API patterns

| # | Question |
| --- | --- |
| 008 | [Consistent hashing ring](./008-consistent-hashing/README.md) |
| 009 | [Distributed ID generator (Snowflake)](./009-snowflake-id/README.md) |
| 010 | [URL shortener service](./010-url-shortener/README.md) |
| 011 | [Idempotency key middleware](./011-idempotency-keys/README.md) |

### Resilience and concurrency

| # | Question |
| --- | --- |
| 012 | [Retry with exponential backoff](./012-retry-backoff/README.md) |
| 013 | [Circuit breaker](./013-circuit-breaker/README.md) |
| 014 | [Concurrency-limited promise pool](./014-promise-pool/README.md) |
| 015 | [Async semaphore and mutex](./015-semaphore-mutex/README.md) |
| 016 | [Debounce and throttle](./016-debounce-throttle/README.md) |
| 017 | [Typed event emitter](./017-event-emitter/README.md) |
| 018 | [Pub/sub broker with topics](./018-pub-sub-broker/README.md) |
| 019 | [Message queue with ack and visibility timeout](./019-message-queue-ack/README.md) |
| 020 | [Priority job queue](./020-priority-job-queue/README.md) |
| 021 | [Timer wheel / delayed task scheduler](./021-delayed-scheduler/README.md) |
| 022 | [Cron expression parser](./022-cron-parser/README.md) |
| 023 | [DataLoader-style batcher](./023-dataloader-batcher/README.md) |
| 024 | [Database connection pool](./024-connection-pool/README.md) |

### Storage engines and data structures

| # | Question |
| --- | --- |
| 025 | [KV store with nested transactions](./025-kv-store-transactions/README.md) |
| 026 | [MVCC key-value store](./026-mvcc-store/README.md) |
| 027 | [KV store with write-ahead log](./027-wal-kv/README.md) |
| 028 | [LSM tree mini](./028-lsm-memtable/README.md) |
| 029 | [Bloom filter](./029-bloom-filter/README.md) |
| 030 | [Skip list](./030-skip-list/README.md) |
| 031 | [Autocomplete with trie](./031-trie-autocomplete/README.md) |
| 032 | [Inverted index search engine](./032-inverted-index-search/README.md) |
| 033 | [Real-time leaderboard](./033-leaderboard/README.md) |
| 034 | [Top-K heavy hitters in a stream](./034-top-k-heavy-hitters/README.md) |
| 035 | [Nearby search (geohash)](./035-geohash-nearby/README.md) |

### Parsing, validation and frameworks

| # | Question |
| --- | --- |
| 036 | [JSON diff and patch](./036-json-patch/README.md) |
| 037 | [Mini schema validator (zod-like)](./037-schema-validator/README.md) |
| 038 | [Robust CSV parser](./038-csv-parser/README.md) |
| 039 | [HTTP router with params](./039-http-router/README.md) |
| 040 | [Middleware pipeline (Koa style)](./040-middleware-pipeline/README.md) |
| 041 | [Dependency injection container](./041-di-container/README.md) |
| 042 | [SQL query builder](./042-query-builder/README.md) |
| 043 | [Database migration runner](./043-migration-runner/README.md) |

### Distributed transactions, events and security

| # | Question |
| --- | --- |
| 044 | [Transactional outbox](./044-outbox-pattern/README.md) |
| 045 | [Saga orchestrator](./045-saga-orchestrator/README.md) |
| 046 | [Event-sourced bank account](./046-event-sourcing/README.md) |
| 047 | [Webhook signing and verification](./047-webhook-signing/README.md) |
| 048 | [JWT encode/verify](./048-jwt-auth/README.md) |
| 049 | [Session store](./049-session-store/README.md) |

### Platform services

| # | Question |
| --- | --- |
| 050 | [Access control (RBAC then ABAC)](./050-rbac-abac/README.md) |
| 051 | [Feature flag service](./051-feature-flags/README.md) |
| 052 | [A/B experiment assignment](./052-ab-test-bucketing/README.md) |
| 053 | [Layered config loader](./053-config-loader/README.md) |
| 054 | [Structured logger](./054-structured-logger/README.md) |
| 055 | [Metrics: counter, gauge, histogram](./055-metrics-histogram/README.md) |
| 056 | [Health check aggregator](./056-health-checker/README.md) |
| 057 | [Load balancer strategies](./057-load-balancer/README.md) |
| 058 | [Service discovery registry](./058-service-registry/README.md) |

### Distributed systems

| # | Question |
| --- | --- |
| 059 | [Leader election with leases](./059-leader-election/README.md) |
| 060 | [Vector clocks](./060-vector-clock/README.md) |
| 061 | [CRDTs](./061-crdt-counters/README.md) |
| 062 | [Merkle tree sync](./062-merkle-tree/README.md) |
| 063 | [Quorum reads/writes](./063-quorum-replication/README.md) |
| 064 | [Shard router](./064-sharding-router/README.md) |

### Low-level design (LLD)

| # | Question |
| --- | --- |
| 065 | [Parking lot (LLD)](./065-parking-lot/README.md) |
| 066 | [Elevator system (LLD)](./066-elevator-system/README.md) |
| 067 | [Vending machine (state pattern)](./067-vending-machine/README.md) |
| 068 | [Library management (LLD)](./068-library-management/README.md) |
| 069 | [Movie ticket booking with seat locks](./069-movie-ticket-booking/README.md) |
| 070 | [Expense sharing (Splitwise)](./070-splitwise/README.md) |
| 071 | [Snake and ladder game (LLD)](./071-snake-ladder/README.md) |
| 072 | [Tic-tac-toe N×N](./072-tic-tac-toe-nxn/README.md) |
| 073 | [Chess move validator](./073-chess-move-validator/README.md) |
| 074 | [Ride sharing matcher](./074-ride-matching/README.md) |
| 075 | [Food delivery order lifecycle](./075-food-delivery-orders/README.md) |
| 076 | [Hotel room booking](./076-hotel-booking/README.md) |
| 077 | [Inventory reservation](./077-inventory-reservation/README.md) |
| 078 | [Cart and pricing rules engine](./078-shopping-cart-pricing/README.md) |
| 079 | [Payment processing state machine](./079-payment-state-machine/README.md) |
| 080 | [Notification service](./080-notification-service/README.md) |
| 081 | [ATM (LLD)](./081-atm-machine/README.md) |
| 082 | [In-memory file system](./082-in-memory-filesystem/README.md) |
| 083 | [Text editor with undo/redo](./083-text-editor-undo/README.md) |
| 084 | [Spreadsheet with formulas](./084-spreadsheet-formulas/README.md) |
| 085 | [Task scheduler with dependencies](./085-task-dependency-scheduler/README.md) |
| 086 | [Stock exchange order book](./086-order-book-matching/README.md) |
| 087 | [Online auction](./087-auction-system/README.md) |
| 088 | [Meeting room scheduler](./088-meeting-scheduler/README.md) |
| 089 | [Chat service rooms](./089-chat-rooms/README.md) |
| 090 | [Coupon system](./090-coupon-system/README.md) |
| 091 | [Workflow engine](./091-workflow-engine/README.md) |
| 092 | [Usage metering and billing](./092-billing-metering/README.md) |

### Backend algorithms

| # | Question |
| --- | --- |
| 093 | [Cursor pagination](./093-cursor-pagination/README.md) |
| 094 | [Stream deduplication](./094-dedup-stream/README.md) |
| 095 | [Union-Find for network connectivity](./095-disjoint-set-network/README.md) |
| 096 | [Interval operations](./096-interval-merger/README.md) |
| 097 | [Ring buffer and log tail](./097-ring-buffer-logs/README.md) |
| 098 | [Route planner](./098-graph-shortest-path/README.md) |
| 099 | [Line diff tool](./099-text-search-diff/README.md) |
| 100 | [Web crawler frontier](./100-url-crawler-scheduler/README.md) |

### Concurrency (extra)

| # | Question |
| --- | --- |
| 101 | [Go-style channels](./101-go-channels/README.md) |
| 102 | [CountDownLatch and CyclicBarrier](./102-latch-and-barrier/README.md) |
| 103 | [Optimistic concurrency control](./103-optimistic-concurrency/README.md) |
| 104 | [Lock manager with deadlock detection](./104-deadlock-detector/README.md) |
| 105 | [Bounded buffer producer/consumer](./105-bounded-producer-consumer/README.md) |
| 106 | [Actor model](./106-actor-system/README.md) |
| 107 | [Structured concurrency (task groups)](./107-structured-concurrency/README.md) |
| 108 | [Race conditions in bank transfers](./108-bank-transfer-race/README.md) |
| 109 | [Request context across async boundaries](./109-async-context/README.md) |
| 110 | [Event loop simulator](./110-event-loop-simulator/README.md) |

<!-- /QUESTIONS -->
