# 15 · Payment system (UPI, Stripe)

**Asked at:** Razorpay, PhonePe, Paytm, Cred, Juspay, Stripe, Amazon Pay, Flipkart, PayPal · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

Payments are the place where "eventually consistent" and "retry until it works" can cost real money. The interviewer is not looking for a clever scaling trick. They want **correctness under failure**:

- **Idempotency** everywhere: a customer tapping "Pay" twice, a client retrying on timeout, a webhook delivered three times. Money must move exactly once.
- A clear **payment state machine**, including the ugly "pending / unknown" state when the bank doesn't answer.
- A **double-entry ledger** as the source of truth for balances, with immutable entries.
- **Reconciliation** with banks and networks, because your records and theirs will disagree sometimes.
- Safe integration with **external providers** (card networks, UPI via NPCI and banks, payment service providers), which are slow and unreliable.
- Security and compliance basics: PCI DSS for card data, tokenisation, encryption, audit logs.

Be explicit about scope. "Design a payment system" can mean a payment gateway (Razorpay, Stripe: merchants accept payments), a wallet (Paytm wallet), or a UPI app (PhonePe, Google Pay). Pick one and say so. This file designs a **payment gateway / payment platform** for merchants, accepting UPI and cards, with payouts to merchants.

## 1. Clarify requirements

### Questions to ask

- Are we the gateway (merchants integrate with us) or an app paying from a user's bank? (Gateway, like Razorpay or Stripe.)
- Which methods? (UPI and cards first. Net banking and wallets have the same shape.)
- Do we store card numbers? (No, use a PCI-compliant vault and network tokens; we keep tokens.)
- Do we handle refunds and settlements to merchants? (Yes, refunds; settlements at a high level.)
- Do we need multi-currency? (INR only.)
- Expected volume? (See estimates.)

### Functional requirements

1. A merchant creates an **order** (amount, currency, reference).
2. The customer pays using UPI (collect or intent / QR) or a card.
3. We route the payment to an acquiring bank or UPI partner bank, track its outcome, and notify the merchant (webhook) and customer.
4. Refunds, full or partial.
5. Daily **settlement**: pay merchants their collected money minus fees, T+1 or T+2.
6. Merchant dashboard: payment history and reports.

### Non-functional requirements

| Property | Target |
|---|---|
| Correctness | No double charges, no lost payments, ledger always balances |
| Consistency | Strong for payment state and ledger; eventual for dashboards and analytics |
| Availability | 99.99% for payment creation and status; degrade non-critical features first |
| Latency | Our own processing under 200 ms p99; total time is dominated by the bank (seconds) |
| Durability | Zero loss of committed payment records; multi-zone synchronous replication |
| Auditability | Every state change and ledger entry immutable and traceable |
| Security | PCI DSS for card flows, encryption at rest and in transit, least-privilege access |

### Out of scope

Fraud model internals (mention where it plugs in), KYC onboarding of merchants, chargeback dispute workflows in detail, international payments.

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**, not real company figures.

**Volume**

- 5 crore (50 million) payment attempts per day.
- Average: 5 × 10⁷ / 86,400 ≈ **580 TPS** (transactions per second).
- Peaks: festive sales and salary days, plus evening spikes. Assume 10x average: **about 6,000 TPS peak**.

Compare with large public numbers to sanity-check: UPI as a whole processes billions of transactions per month nationally, so one gateway handling a few thousand TPS at peak is reasonable.

**Write amplification**

- Each payment: 1 payment row, about 5 to 8 state transitions (events), 2 to 4 ledger entries on success, 1 to 3 outbound webhooks.
- At peak: 6,000 × ~15 writes ≈ **90,000 DB writes per second** across all stores. This needs sharding.

**Storage**

- Payment row plus events and ledger lines: about 3 KB per payment.
- 5 × 10⁷ × 3 KB = 150 GB per day ≈ 55 TB per year. Regulations typically require keeping records for years, so plan for hundreds of TB, with older data moved to cheaper storage but still queryable.

**Status polling and webhooks**

- Merchants and apps poll payment status. Assume 3 status reads per payment: 1,800 read QPS average, 18,000 at peak. Serve from primary for freshness, or from a cache updated on state change.

## 3. API design

Every mutating API takes an `Idempotency-Key`. Amounts are integers in the smallest unit (paise), never floats.

```http
POST /v1/orders
Idempotency-Key: ord-req-7f2a
Authorization: Basic <merchant key>
{ "amount": 49900, "currency": "INR", "receipt": "INV-1023", "notes": { "cart_id": "c_77" } }
→ 201 { "id": "order_Nx1", "amount": 49900, "status": "created" }
```

```http
POST /v1/payments
Idempotency-Key: pay-req-91ab
{ "order_id": "order_Nx1", "method": "upi", "upi": { "flow": "intent" } }
→ 201
{ "id": "pay_Q7", "status": "pending",
  "next_action": { "type": "upi_intent", "uri": "upi://pay?pa=merchant@bank&am=499.00&tr=pay_Q7..." } }
```

```http
POST /v1/payments
{ "order_id": "order_Nx1", "method": "card", "card": { "token": "tok_abc" } }
→ 201 { "id": "pay_Q8", "status": "requires_action", "next_action": { "type": "redirect_3ds", "url": "https://acs.bank/..." } }
```

```http
GET /v1/payments/pay_Q7
→ 200 { "id": "pay_Q7", "status": "captured", "amount": 49900, "method": "upi", "rrn": "435912345678", "created_at": "..." }

POST /v1/payments/pay_Q7/refunds
Idempotency-Key: rf-1
{ "amount": 10000 }
→ 201 { "id": "rfnd_1", "status": "pending" }
```

**Webhook to merchant** (signed with HMAC so the merchant can verify it came from us):

```http
POST https://merchant.example/webhooks/payments
X-Signature: sha256=...
{ "event": "payment.captured", "event_id": "evt_55", "payload": { "payment": { "id": "pay_Q7", "amount": 49900 } } }
```

**Inbound callback from bank / UPI partner** (internal):

```http
POST /internal/psp/callback/upi
{ "txn_ref": "pay_Q7", "status": "SUCCESS", "rrn": "435912345678", "amount": "499.00" }
```

## 4. Data model

**Primary store: a relational database (PostgreSQL or MySQL), sharded by `merchant_id` or `payment_id`.** We need ACID transactions, unique constraints and strong consistency. NoSQL stores can work (some large processors use them), but you must then build these guarantees yourself.

```text
orders
  order_id PK, merchant_id, amount, currency, receipt, status, created_at
  UNIQUE (merchant_id, receipt)                  -- optional business dedupe

payments
  payment_id PK          -- globally unique, time-sortable
  order_id, merchant_id (index)
  amount BIGINT          -- paise
  method, status, version
  psp_name, psp_txn_ref (UNIQUE with psp_name), rrn
  failure_code, created_at, updated_at

payment_events            -- append-only audit of every transition
  payment_id, seq, from_status, to_status, source (api|callback|recon|poll), payload, ts

idempotency_keys
  (merchant_id, key) PK, request_hash, response_body, status (in_progress|done), created_at
  -- TTL 24 h to 7 days

ledger_accounts
  account_id PK, owner_type (merchant|customer_clearing|fees|bank|refunds), currency

ledger_entries            -- immutable, double entry
  entry_id PK, txn_id, account_id, direction (DEBIT|CREDIT), amount, created_at
  -- constraint: for each txn_id, sum(DEBIT) = sum(CREDIT)

outbox
  id PK, aggregate_id, event_type, payload, created_at, published_at NULL

settlements
  settlement_id PK, merchant_id, period, gross, fees, tax, net, status, utr
```

**Card data** lives in a separate, PCI-scoped **vault** service with its own network segment and keys. The rest of the system only sees tokens.

## 5. High-level architecture

```mermaid
flowchart LR
  M[Merchant server / SDK] --> GW[API gateway<br/>auth, rate limit, TLS]
  C[Customer app / checkout] --> GW

  GW --> PS[Payment service<br/>state machine + idempotency]
  PS --> DB[(Payments DB<br/>Postgres, sharded,<br/>sync replica)]
  PS --> RISK[Risk / fraud check]
  PS --> ROUTER[Smart router]
  ROUTER --> UPI[UPI connector<br/>partner bank → NPCI]
  ROUTER --> CARD[Card connector<br/>acquirer → network]
  CARD --> VAULT[(Card vault<br/>PCI zone)]

  UPI -->|callback| CB[Callback handler]
  CARD -->|callback| CB
  CB --> PS

  PS -->|outbox| K[(Kafka)]
  K --> LEDGER[Ledger service]
  LEDGER --> LDB[(Ledger DB<br/>double entry)]
  K --> WH[Webhook dispatcher]
  WH --> M
  K --> NOTIF[Customer notifications]

  RECON[Reconciliation jobs] --> DB
  RECON --> LDB
  RECON -->|bank/NPCI settlement files| SFTP[(Settlement files)]
  SETTLE[Settlement service] --> LDB
  SETTLE --> PAYOUT[Payout to merchant bank]
  POLL[Status poller] --> UPI
  POLL --> CARD
```

### Flow: UPI intent payment

1. Merchant creates an order. Checkout calls `POST /payments` with method UPI and an idempotency key.
2. Payment service checks the idempotency table, runs a quick risk check, creates a `payments` row with status `CREATED`, and asks the router for a UPI partner bank.
3. The UPI connector registers the transaction with the partner bank and returns an intent URI. Status becomes `PENDING`. The customer's UPI app opens, the customer enters their UPI PIN, and the payer's bank debits them via NPCI.
4. The partner bank sends a callback to us with `SUCCESS` or `FAILURE`. The callback handler verifies the signature, then moves the payment `PENDING → CAPTURED` with a guarded update, writes an event and an outbox row in the same transaction.
5. Kafka carries `payment.captured` to the ledger (credits the merchant's balance), webhook dispatcher (notifies the merchant), and notifications.
6. If no callback arrives within, say, 2 minutes, the **status poller** asks the partner bank for the status. Unresolved payments go to reconciliation.

### Flow: Card payment

Similar, with extra steps: tokenised card → acquirer → card network → issuer bank. Usually involves 3-D Secure (OTP) as a redirect. Cards often use **authorise then capture**: authorise holds the money on the card, capture actually takes it (immediately or later, for example when the order ships).

## 6. Deep dives

### Deep dive 1: Idempotency, end to end

There are at least four places where a duplicate can sneak in:

1. **Client → us.** The merchant's server times out and retries `POST /payments`.
   - Store `(merchant_id, idempotency_key)` with a hash of the request body.
   - First request: insert with status `in_progress` (unique constraint makes concurrent duplicates fail), do the work, store the response.
   - Retry with the same key and same body: return the stored response. Same key, different body: return 422.
   - Retry while the first is still `in_progress`: return 409 "request in progress", the client retries later.
2. **Us → bank.** We time out calling the partner bank. Did the bank create the transaction? We don't know. **Never create a new transaction with a new reference.** Retry with the **same** transaction reference (`pay_Q7`), which the bank treats as a duplicate, or query status by that reference.
3. **Bank → us (callbacks).** Callbacks can arrive twice, late or out of order (a `FAILURE` after a `SUCCESS` from a retry). The state machine handles this: a guarded update only allows valid transitions, and terminal states don't change, except through explicit reconciliation flows.
4. **Us → merchant (webhooks).** We deliver at least once with retries; each webhook has an `event_id` so the merchant can dedupe.

The general rule: **one business operation has one ID that stays the same across every retry, at every hop.**

### Deep dive 2: The payment state machine and the "unknown" state

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> PENDING: sent to bank / intent shown
  CREATED --> FAILED: validation or risk reject
  PENDING --> AUTHORIZED: card auth success
  AUTHORIZED --> CAPTURED: capture
  AUTHORIZED --> VOIDED: cancel before capture / auth expiry
  PENDING --> CAPTURED: UPI success
  PENDING --> FAILED: bank failure
  PENDING --> UNKNOWN: timeout, no response
  UNKNOWN --> CAPTURED: poll / recon says success
  UNKNOWN --> FAILED: poll / recon says failure
  CAPTURED --> PARTIALLY_REFUNDED
  CAPTURED --> REFUNDED
  PARTIALLY_REFUNDED --> REFUNDED
```

The hardest part is **UNKNOWN** (sometimes called "deemed" or "pending" in UPI language). The customer's money may have been debited but we didn't get a confirmation. What to do:

- Never show "failed" to the customer when the real outcome is unknown. Show "processing, we'll update you".
- Poll the bank's status API with backoff (for example at 30 s, 2 min, 10 min, 1 h).
- If still unknown at the end of the day, **reconciliation** against the bank's settlement file decides.
- If the customer was debited but the merchant's order was cancelled, issue an automatic refund. NPCI and the RBI set timelines for resolving failed transactions where money was debited, so this flow must be automated and tracked against those deadlines.

Every transition is written with:

```sql
UPDATE payments
SET status = 'CAPTURED', version = version + 1, rrn = $rrn, updated_at = now()
WHERE payment_id = $id AND status IN ('PENDING','UNKNOWN') AND version = $v;
-- plus INSERT INTO payment_events (...) and INSERT INTO outbox (...) in the same transaction
```

### Deep dive 3: Double-entry ledger

Never store a merchant's balance as one mutable number that you add to and subtract from. Bugs and races there are impossible to audit. Instead, record every money movement as a **transaction with at least two entries** whose debits equal credits. Balances are derived by summing entries (and cached in a balance table updated in the same DB transaction).

Example: customer pays ₹499 to a merchant, our fee is 2% (₹9.98) plus 18% GST on the fee (₹1.80).

| txn | account | debit | credit |
|---|---|---|---|
| T1 (capture) | bank_clearing (money owed to us by the bank) | 49,900 | |
| T1 | merchant_payable:M1 | | 48,722 |
| T1 | fee_revenue | | 998 |
| T1 | gst_payable | | 180 |

Amounts in paise. Debits = 49,900 = 48,722 + 998 + 180 = credits. The transaction balances.

Later, settlement:

| txn | account | debit | credit |
|---|---|---|---|
| T2 (settle) | merchant_payable:M1 | 48,722 | |
| T2 | bank_operating | | 48,722 |

Properties to mention:

- **Immutable**: never update or delete entries. Mistakes are fixed by a new reversing transaction.
- **Balanced**: enforced in code and checked continuously (sum of all debits = sum of all credits).
- **Idempotent**: each ledger transaction has a unique `txn_id` derived from the business event (`capture:pay_Q7`), so replaying a Kafka message doesn't post twice.
- **Single-writer per account shard** or row-level locks on balance rows prevent races when two captures for the same merchant land at once. For very hot accounts (a huge merchant), split into sub-accounts and sum them, or batch postings.

The ledger can be updated **synchronously** in the same DB as payments (simplest, strongest) or **asynchronously** from Kafka (better isolation, needs idempotency and monitoring for lag). For an SDE-2 answer, either is fine if you explain the trade-off. I'd go async with the outbox, because it keeps the payment path fast and the ledger as a separate, carefully controlled service.

### Deep dive 4: Reconciliation

Your system, the partner banks and NPCI or card networks each keep their own records. They will disagree, because of timeouts, late callbacks, bank-side reversals and bugs. Reconciliation is the safety net.

- **Inputs**: our payments and ledger; daily settlement and MIS files from each bank or network (often CSV over SFTP or APIs); bank statements for our nodal or escrow account.
- **Matching**: join on a common reference (our transaction ID, the RRN for UPI, the ARN for cards) and compare amount and status.
- **Outcomes**:

| Our status | Bank status | Action |
|---|---|---|
| CAPTURED | SUCCESS | Matched |
| UNKNOWN / FAILED | SUCCESS | Mark captured (late success), notify merchant, or refund if the order was cancelled |
| CAPTURED | FAILED / missing | Investigate; reverse ledger entry; alert, as this means we credited a merchant for money we didn't get |
| Missing | SUCCESS | Orphan transaction: create a record and refund the customer |
| Amount differs | | Manual review queue |

- Run it as a batch job (Spark or plain SQL on a warehouse) daily, and a lighter near-real-time version every hour for fast resolution.
- Track a **reconciliation rate** and age of unmatched items as top-level business metrics.

## 7. Scaling and bottlenecks

- **Shard the payments DB** by `merchant_id` (keeps a merchant's data together for dashboards) or by `payment_id` (even spread). A very large merchant can be a hot shard; hashing `payment_id` avoids that, and merchant dashboards read from a separate analytics store.
- **Synchronous replication within the region** (to a standby in another zone) for zero data loss on primary failure. Accept the small latency cost.
- **Async everything that isn't the money decision**: webhooks, emails, analytics, dashboard updates go through Kafka.
- **Smart routing**: spread traffic across several partner banks and acquirers, routing by success rate, latency and cost. If one bank's success rate drops, shift traffic away automatically. This is a big real-world lever for success rates.
- **Rate limit per merchant** to protect shared resources and catch runaway integrations.
- **Read scaling**: status reads from a cache updated on each transition (write-through to Redis with a short TTL), falling back to the primary.
- **Bulkheads**: separate thread pools and connection pools per bank connector, so one slow bank doesn't exhaust threads for all.

## 8. Reliability and failure handling

| Failure | Handling |
|---|---|
| Partner bank slow or down | Circuit breaker per connector; router shifts traffic to other banks; payments in flight go to UNKNOWN and are polled |
| Our service crashes mid-payment | State is in the DB; on restart, a sweeper finds payments stuck in CREATED/PENDING beyond a threshold and polls or expires them |
| DB primary fails | Promote the synchronous standby; zero committed data lost; brief write unavailability |
| Kafka down | Outbox rows keep accumulating in the DB; relay publishes when Kafka recovers; payment decisions continue |
| Duplicate callbacks | Guarded state transitions make them no-ops |
| Webhook endpoint of merchant down | Retry with exponential backoff for up to 24 to 72 hours; dashboard shows failed deliveries; merchant can also poll |
| Clock skew between services | Don't rely on wall-clock ordering; use DB sequence numbers and versions |
| Region outage | Active-passive with a warm standby region and replicated data; failover is a deliberate decision because split-brain in payments is very costly |
| Bug posts wrong ledger entries | Ledger is immutable; fix with reversing entries; continuous balance checks catch it fast |

**Graceful degradation order**: keep payment creation, bank calls and status first; delay webhooks, reports and dashboards; pause non-essential features like analytics.

## 9. Trade-offs and alternatives

| Decision | Chosen | Alternative | Reason |
|---|---|---|---|
| Primary DB | Sharded Postgres with sync standby | Cassandra / DynamoDB | ACID, unique constraints, guarded updates; NoSQL needs more custom correctness work |
| Balance tracking | Double-entry immutable ledger | Single balance column | Auditability, easier error detection |
| Ledger update | Async via outbox + Kafka, idempotent | Same transaction as payment | Isolation and speed vs simplicity; both valid |
| Distributed workflow | Saga with state machine and compensations (refund, void) | Two-phase commit across services and banks | Banks don't support 2PC; sagas fit long-running external steps |
| Delivery to merchants | At-least-once webhooks + event IDs | Exactly-once | Exactly-once over HTTP isn't achievable; dedupe on receiver |
| Amounts | Integer paise | Floats / decimals in JSON | No rounding errors |
| Card data | External vault + tokens | Store encrypted PANs ourselves | Smaller PCI scope, less risk |
| Region strategy | Active-passive | Active-active | Active-active for payments needs very careful conflict handling |

## 10. Follow-up questions

**Q1. How do you prevent a customer being charged twice if they tap "Pay" twice?**
The checkout creates one payment per attempt with an idempotency key tied to the order. The order allows only one captured payment (a unique constraint or a guarded update on the order). If a second payment somehow succeeds, it's detected (two captured payments for one order) and auto-refunded.

**Q2. What's the difference between authorisation and capture?**
Authorisation asks the issuer to hold funds; capture moves them. Hotels and e-commerce often authorise at order time and capture on shipment. Uncaptured authorisations expire after some days, releasing the hold. UPI is typically single-step (direct debit), though UPI also supports mandates and one-time blocks for some cases.

**Q3. How would you implement refunds safely?**
A refund is a new entity with its own idempotency key and state machine. Validate that total refunds don't exceed the captured amount, using a guarded update or a lock on the payment row. Post ledger entries (debit merchant payable, credit refund clearing). Call the bank's refund API with the refund ID as the reference. Poll and reconcile like a payment.

**Q4. How do you handle a webhook that arrives before the API response?**
It can happen: the bank callback is processed and our webhook fires before the merchant's original API call returns. Merchants must treat webhooks and API responses as two sources for the same state and use the latest status by checking `GET /payments/{id}`. Document this clearly.

**Q5. How do you design for PCI DSS?**
Keep raw card data inside a small, isolated vault with its own network segment, HSM-backed encryption keys, strict access logging and minimal code. Everything else uses tokens. Use network tokenisation and the RBI card-on-file tokenisation rules for saved cards. Mask card numbers in logs.

**Q6. Why not use 2-phase commit across payment, ledger and order services?**
2PC needs every participant to support prepare/commit, and blocks if the coordinator fails. External banks don't participate. A saga (a sequence of local transactions with compensating actions like refund or void) plus idempotency and reconciliation is the practical pattern.

**Q7. How do you calculate the success rate and improve it?**
Success rate = captured / attempted, sliced by method, bank, app and error code. Improve with smart routing to the best-performing partner bank, retrying on a different route for retriable errors (with care not to double-debit), better UX on 3DS and UPI app handoff, and fixing common error causes.

**Q8. A merchant says "your dashboard shows ₹10 lakh collected but I only received ₹9.6 lakh". How do you debug?**
Pull their ledger for the period: captured gross, minus fees and GST, minus refunds, minus chargebacks, minus amounts still in the settlement cycle (T+1 or T+2). The ledger explains every paisa. Compare settlement records with the UTRs of bank transfers.

## 11. Common mistakes

- Using floats for money.
- No idempotency keys, or generating a new bank reference on each retry.
- Treating a timeout as a failure and telling the customer "payment failed" while money was actually debited.
- Storing balances as a mutable counter instead of a ledger.
- Ignoring reconciliation, as if banks always respond correctly.
- Publishing events without an outbox, so the ledger misses captured payments.
- Proposing 2PC with external banks.
- Putting card numbers in the main database or logs.
- Spending all the time on scale; at a few thousand TPS, correctness is the real challenge.

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0–5 | Pick the scope (gateway vs wallet vs UPI app), methods, refunds, settlement. |
| 5–9 | Estimates: TPS average and peak, writes per payment, storage. Note that correctness dominates. |
| 9–14 | APIs with idempotency keys, paise amounts, webhooks with signatures. |
| 14–19 | Data model: payments, events, idempotency, outbox, ledger. Relational DB with reasons. |
| 19–25 | Architecture diagram; UPI flow end to end with callback and poller. |
| 25–40 | Deep dives: idempotency at every hop, state machine with UNKNOWN, double-entry ledger, reconciliation. |
| 40–45 | Failures, trade-offs (saga vs 2PC), follow-ups. |

## Practise it

1. Write the double-entry table for: a ₹1,000 payment with 2% fee and 18% GST on the fee, then a ₹200 partial refund, then settlement. Check that every transaction balances.
2. Implement an idempotency middleware in TypeScript with an in-memory store: same key and body returns the saved response, same key with a different body returns 422, concurrent duplicates return 409. Write tests for all three.
3. Draw the payment state machine from memory and mark which transitions can come from callbacks, pollers or reconciliation.
4. Explain to a friend, in 2 minutes, why "timeout" must not mean "failed" in payments.
5. Mock round: have someone ask "the partner bank was down for 20 minutes during a sale, walk me through what happened to payments in flight and after". Practise covering circuit breaker, routing, UNKNOWN state, polling and reconciliation in order.
