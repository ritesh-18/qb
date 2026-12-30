# 03 · Notification system (push, SMS, email)

**Asked at:** Amazon, Flipkart, Swiggy, PhonePe, Meesho, Microsoft · **Level:** SDE-2 · **Time:** 45 to 60 minutes

---

## What the interviewer is looking for

Almost every product sends notifications: "Your order is out for delivery", "OTP is 482913", "Your SIP of Rs 5,000 was debited". A notification system is a shared platform that other teams call. The interviewer wants to see:

- **Separation of concerns**: one platform, many channels (push, SMS, email, in-app, WhatsApp), each with its own third-party provider.
- **Asynchronous design**: callers shouldn't wait for an SMS gateway; use queues.
- **Reliability**: retries, at-least-once delivery, idempotency so users don't get the same OTP 3 times.
- **Priorities**: an OTP must not wait behind 5 crore marketing messages.
- **User preferences and regulations**: opt-outs, quiet hours, and in India, DLT registration for SMS templates and TRAI rules for promotional messages.
- **Provider failure**: what happens when your SMS provider goes down during a sale.

A story worth keeping in mind: during a big sale, a marketing team schedules a campaign to 4 crore users at 8 pm. At 8:01 pm, a customer is trying to log in and their OTP takes 6 minutes to arrive, because it is queued behind the campaign. The customer gives up. That single scenario is why priority queues and per-channel isolation are the centre of this design.

---

## 1. Clarify requirements

### Questions to ask

1. Which channels: mobile push (Android FCM, iOS APNs), SMS, email, in-app inbox, WhatsApp?
2. Who calls this system: other internal services only, or also a marketing campaign tool?
3. Types of notification: transactional (OTP, order update), and promotional (offers)? Do they have different priorities?
4. Scale: how many notifications per day? Peak?
5. Do we need templates and localisation (Hindi, Tamil, English)?
6. Do we need delivery tracking (sent, delivered, opened, clicked)?
7. User preferences: opt-out per category, quiet hours?
8. Is ordering important? (Usually not, except "order placed" before "order delivered".)

### Functional requirements (agreed)

- Internal services send a notification request for a user with a template ID and parameters.
- Support channels: push, SMS, email, in-app. Pluggable for WhatsApp later.
- Templates with variables and multiple languages.
- User preferences: per channel and per category opt-in/opt-out; quiet hours for promotional messages.
- Bulk campaigns: send to a segment of crores of users.
- Scheduled notifications ("remind me at 9 am").
- Delivery status tracking and a simple status API.

### Non-functional requirements

- **Scale**: 100 crore (1 billion) notifications per day across channels (assumption).
- **Latency**: OTPs and critical transactional messages handed to the provider within 1 to 2 seconds. Promotional within minutes to hours is fine.
- **Reliability**: at-least-once delivery to the provider; avoid duplicates using idempotency.
- **Availability**: 99.99% for accepting requests. The platform must accept and queue even if a provider is down.
- **Isolation**: one channel or one campaign must not slow down others.

### Out of scope

- Building our own SMS gateway or email server (we use providers: for example, several Indian SMS aggregators, Amazon SES or SendGrid for email, FCM and APNs for push).
- The campaign segmentation engine (assume it gives us a list of user IDs).

---

## 2. Back-of-the-envelope estimates

Assumptions (state them):

- 100 crore (1 billion) notifications per day.
- Split: push 70%, in-app 15%, email 10%, SMS 5%.
- Transactional 30%, promotional 70%.
- Peak is 10x average because campaigns cluster at certain hours (and festival sales).

**Throughput**

- Average: 1,000,000,000 ÷ 86,400 ≈ **11,600 per second**.
- Peak: about **1.2 lakh (120,000) per second**.
- SMS: 5% → 5 crore per day → about 580 per second average, 5,800 at peak. SMS providers often have per-account throughput limits (TPS), so we'll need several providers or accounts.
- Push: 70 crore a day → about 8,100 per second average, 81,000 at peak.

**Storage**

- Notification record (ID, user, channel, template, params, status, timestamps): about 500 bytes.
- 1 billion × 500 bytes = **500 GB per day**.
- Keep 30 days hot for status queries and in-app inbox = 15 TB. Older data goes to cheap storage (S3 + Parquet) for analytics.
- Status events (sent, delivered, opened): maybe 2 to 3 per notification, each about 100 bytes → 200 to 300 GB per day more.

**Cost signal**: SMS costs real money per message (in India, roughly paise per SMS depending on route and volume; treat as an assumption). Push and in-app are almost free. So the system should prefer push and fall back to SMS only when needed. Interviewers like seeing cost in the design.

**What the numbers tell us**

- 1.2 lakh per second at peak needs a partitioned queue (Kafka) and many stateless workers.
- 500 GB per day needs a horizontally scalable store for the notification log (Cassandra/ScyllaDB or DynamoDB), not one Postgres.
- Provider rate limits, not our servers, will be the bottleneck for SMS and email.

---

## 3. API design

### Send a notification (called by internal services)

```
POST /v1/notifications
Idempotency-Key: order-7781234-shipped
{
  "user_id": "u_123456",
  "template_id": "order_shipped",
  "category": "transactional",        // transactional | promotional | critical
  "channels": ["push", "sms"],        // optional; default from template + user prefs
  "params": { "order_id": "OD7781234", "eta": "Tuesday" },
  "locale": "hi-IN",                  // optional; default from user profile
  "send_at": null,                    // or ISO time for scheduled
  "ttl_seconds": 3600                 // drop if not delivered within 1 hour
}

202 Accepted
{ "notification_id": "ntf_01JFH...", "status": "queued" }
```

`202 Accepted` is the right status: we've accepted the work, not finished it.

### Send OTP (a special fast path, often a separate endpoint)

```
POST /v1/otp/send
{ "phone": "+919876543210", "template_id": "login_otp", "params": { "otp": "482913" } }
202 Accepted
{ "notification_id": "ntf_...", "status": "queued" }
```

### Bulk / campaign

```
POST /v1/campaigns
{
  "template_id": "bbd_sale_live",
  "segment_id": "seg_active_90d",
  "channels": ["push"],
  "send_at": "2026-12-24T20:00:00+05:30",
  "throttle_per_second": 50000
}
201 Created
{ "campaign_id": "cmp_88", "estimated_recipients": 42000000 }
```

### Status

```
GET /v1/notifications/{notification_id}
200 OK
{
  "notification_id": "ntf_01JFH...",
  "user_id": "u_123456",
  "deliveries": [
    { "channel": "push", "status": "delivered", "provider": "fcm", "updated_at": "..." },
    { "channel": "sms",  "status": "skipped", "reason": "push_delivered" }
  ]
}
```

### User preferences

```
GET  /v1/users/{user_id}/preferences
PUT  /v1/users/{user_id}/preferences
{ "promotional": { "sms": false, "push": true, "email": true },
  "quiet_hours": { "start": "22:00", "end": "08:00", "tz": "Asia/Kolkata" } }
```

### In-app inbox

```
GET /v1/users/{user_id}/inbox?cursor=...&limit=20
```

---

## 4. Data model

### Templates (Postgres; small, relational, edited by humans)

| Column | Notes |
|---|---|
| `template_id` | PK |
| `channel` | push, sms, email |
| `locale` | en-IN, hi-IN, ta-IN... |
| `body`, `subject`, `title` | With placeholders like `{{order_id}}` |
| `dlt_template_id` | For Indian SMS regulation, the registered template ID |
| `category` | transactional / promotional |
| `version` | |

### User preferences (Postgres or DynamoDB, keyed by `user_id`)

`user_id`, per category per channel flags, quiet hours, preferred language. Heavily read, so cached in Redis.

### Device tokens (DynamoDB/Cassandra, keyed by `user_id`)

`user_id`, `device_id`, `platform` (android/ios/web), `push_token`, `app_version`, `last_seen_at`. A user can have several devices. Tokens become invalid when the app is uninstalled; FCM/APNs tell us, and we delete them.

### Notification log (Cassandra/ScyllaDB, high write volume)

Table `notifications_by_user`, partition key `user_id`, clustering key `created_at DESC`:

| Column | Notes |
|---|---|
| `user_id` | Partition key |
| `created_at`, `notification_id` | Clustering (time-ordered) |
| `template_id`, `params`, `channel`, `status`, `provider`, `provider_msg_id` | |

Table `notifications_by_id` for status lookup by ID. TTL of 30 days on both.

Why Cassandra/ScyllaDB: write-heavy (hundreds of thousands of writes per second), time-ordered access per user, natural TTL support, linear horizontal scaling.

### Idempotency store (Redis with TTL, backed by the log)

`idem:{caller}:{key} → notification_id`, TTL 24 hours. Set with `SET NX`.

---

## 5. High-level architecture

```mermaid
flowchart TB
    S1[Order service] --> API
    S2[Auth service OTP] --> API
    S3[Campaign tool] --> CS[Campaign scheduler]
    API[Notification API] --> V[Validate, idempotency,<br/>prefs, render template]
    CS --> FAN[Fan-out workers<br/>segment → per-user jobs]
    FAN --> V
    V --> KC[[Kafka: critical]]
    V --> KT[[Kafka: transactional]]
    V --> KP[[Kafka: promotional]]
    SCH[(Scheduled store)] --> SW[Scheduler worker] --> V
    KC --> PW[Push workers] --> FCM[FCM / APNs]
    KC --> SMSW[SMS workers] --> SMSP[SMS providers A, B]
    KT --> PW
    KT --> SMSW
    KT --> EW[Email workers] --> ESP[Email provider]
    KP --> PW
    KP --> EW
    PW --> LOG[(Notification log<br/>Cassandra)]
    SMSW --> LOG
    EW --> LOG
    SMSP -- delivery callbacks --> CB[Webhook receiver] --> LOG
    V --> PREF[(Prefs + device tokens<br/>Redis cache)]
```

In practice there are separate topics per **priority and channel** (for example `sms.critical`, `push.promotional`), so each can scale and be throttled independently.

### Flow 1: transactional notification (order shipped)

1. Order service calls `POST /v1/notifications` with an idempotency key `order-7781234-shipped`.
2. API checks the idempotency store. If seen before, return the existing ID.
3. Load user preferences and device tokens (from Redis cache).
4. Decide channels: template says push + SMS fallback; user allows both.
5. Render the template in the user's language.
6. Write a `queued` record to the log; publish to `push.transactional` partitioned by `user_id`.
7. Return 202.
8. Push worker consumes, calls FCM, records `sent`. If FCM says the token is invalid, remove it; if the user has no valid device, publish an SMS fallback.

### Flow 2: OTP

Same path, but with category `critical`. Goes to `sms.critical`, consumed by a dedicated worker pool with reserved provider capacity. No quiet hours, no preference checks (except blocking), short TTL (5 minutes; an OTP delivered after it expired is useless).

### Flow 3: campaign to 4 crore users

1. Campaign tool creates a campaign with `send_at` 8 pm.
2. At 8 pm, the campaign scheduler splits the segment (stored as a file in S3 or a table) into chunks of 10,000 user IDs.
3. Fan-out workers process chunks in parallel: check preferences and quiet hours, render, publish to `push.promotional`.
4. A throttle (token bucket) caps the campaign at, say, 50,000 per second, so it takes about 13 to 14 minutes and doesn't swamp providers or our own app servers (users who tap the push all open the app at once).

---

## 6. Deep dives

### Deep dive 1: priorities and isolation

Problem: promotional volume is huge and bursty; OTPs are small and urgent.

Options:

- **Single queue with a priority field**: Kafka doesn't support priority within a topic. RabbitMQ supports priority queues, but at our scale one queue is a bottleneck.
- **Separate topics per priority and channel** (chosen): `sms.critical`, `sms.transactional`, `sms.promotional`, and the same for push and email. Separate consumer groups with their own worker pools and autoscaling.
- **Reserved provider capacity**: if an SMS provider gives us 1,000 TPS, reserve 300 for critical, 400 for transactional, and let promotional use what's left. Implemented as token buckets per (provider, priority).

Also: promotional workers check the lag on critical topics and pause themselves if critical lag grows. This is a simple form of back-pressure.

### Deep dive 2: reliability, retries and duplicates

Delivery chain: our API → Kafka → worker → provider → carrier → phone. Any hop can fail.

- **Producer side**: Kafka producer with `acks=all` so a message is durable once the API returns 202.
- **Worker side**: commit the Kafka offset only after the provider accepts the message. If the worker crashes before committing, another worker will process the message again (at-least-once).
- **Duplicates**: before calling the provider, the worker does `SET NX sent:{notification_id}:{channel}` in Redis (with TTL). If the key already exists, skip. There's still a tiny window (provider accepted, worker crashed before setting the key) where a duplicate is possible. Accept it, or set the key before calling and clear it on a definite failure. For OTPs, a rare duplicate SMS is acceptable; for a "money debited" message, still acceptable but should be rare.
- **Retries**: exponential backoff with jitter (1 s, 2 s, 4 s, 8 s...), using retry topics (`sms.retry.10s`, `sms.retry.1m`) rather than sleeping in the worker. After N attempts or after the notification's TTL, send to a dead letter topic and mark `failed`.
- **Provider errors**: distinguish permanent (invalid number, unsubscribed, invalid push token) from temporary (timeout, 5xx, throttled). Never retry permanent errors.

### Deep dive 3: multiple providers and failover

For SMS in India, it's common to use two or more aggregators, because a single provider can have outages or slow delivery on some telecom operators.

- A **provider router** picks a provider per message based on health score (recent success rate and latency from delivery receipts), cost and capacity.
- **Circuit breaker** per provider: if the error rate goes above a threshold in the last minute, stop sending to it for 30 seconds, route to the backup.
- **Delivery receipts (DLRs)** arrive later via webhooks. Track the time from send to delivered per provider per operator. If provider A's delivery rate to one operator drops, shift that operator's traffic to provider B.
- Same idea for email (two ESPs) and push (push has only FCM and APNs, so no alternative; instead, fall back to SMS or in-app).

### Deep dive 4: preferences, quiet hours and regulation

- **Preferences** are checked at fan-out time and again just before send (in case the user unsubscribed in between, for long-scheduled campaigns).
- **Quiet hours**: promotional messages that would land during 10 pm to 8 am in the user's time zone are delayed (pushed to the scheduler), not dropped.
- **Frequency capping**: max 3 promotional pushes per user per day. Implemented as a per-user counter in Redis with a daily TTL. Without it, five teams each send "just one" push and the user uninstalls the app.
- **India-specific SMS regulation**: under TRAI's commercial communication rules, businesses register their sender IDs (headers) and message templates on DLT (distributed ledger technology) platforms run by telecom operators. Messages that don't match a registered template can be blocked by the operator. So templates store the DLT template ID, and rendering must match the registered text. Promotional SMS also respect the national do-not-disturb preferences. You don't need deep legal detail; showing awareness is enough.

---

## 7. Scaling and bottlenecks

| Component | Bottleneck | Fix |
|---|---|---|
| Notification API | Request spikes | Stateless, autoscale; do minimal work synchronously |
| Preference and token lookups | 1.2 lakh reads/s | Redis cache in front of the store; batch lookups during fan-out |
| Kafka | Throughput per topic | Partition by `user_id`; enough partitions for worker parallelism (say 100+ per busy topic) |
| Workers | Provider latency (100 to 500 ms per call) | Many concurrent requests per worker (async I/O); use provider batch APIs (FCM and email providers accept batches) |
| Providers | Their rate limits | Multiple providers/accounts; per-provider token buckets |
| Notification log | 500 GB/day writes | Cassandra cluster, TTL, partition by user |
| Campaign fan-out | 4 crore users at once | Chunked jobs, throttle, spread over minutes |
| App backend after a push | Thundering herd of app opens | Throttle campaign rate; stagger by user ID buckets |

The last row is easy to forget: sending 4 crore pushes in 1 minute can take down your own app's backend when crowds of users tap at once. Coordinate campaign speed with backend capacity.

---

## 8. Reliability and failure handling

| Failure | Effect | Handling |
|---|---|---|
| SMS provider down | SMS not sent | Circuit breaker, route to backup provider |
| All SMS providers slow | OTP delays | Critical traffic has reserved capacity; offer voice OTP or WhatsApp fallback; show "Resend OTP" in app |
| Kafka broker failure | Partitions move to other brokers | Replication factor 3, `min.insync.replicas=2` |
| Worker crash | Messages reprocessed | Offsets committed after send; dedupe key in Redis |
| Redis (dedupe) down | Duplicates possible | Fall back to checking the log (slower), or accept rare duplicates |
| Bad template deployed | Garbage sent to crores | Template preview and test send; staged rollout for campaigns (send to 1% first, check error and complaint rates) |
| Stale push tokens | Wasted sends | Remove tokens on "unregistered" responses |
| Notification arrives after it's useful | Confusing (OTP after 10 min) | TTL per notification; drop expired ones |

Degradation priority: critical > transactional > promotional. Under stress, pause promotional entirely.

---

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Queue | Kafka, topics per channel and priority | RabbitMQ with priority queues, SQS | Throughput, replay, many consumer groups; RabbitMQ is fine at smaller scale |
| Delivery semantics | At-least-once + dedupe | Exactly-once | Exactly-once across third-party providers isn't possible; dedupe gets close |
| Log store | Cassandra with TTL | Postgres, DynamoDB | Write volume and per-user time-ordered reads; DynamoDB equally valid |
| Template rendering | At enqueue time | At send time | Fixes content at request time; but must re-check prefs at send time |
| Fan-out | Chunked workers + throttle | Send all at once | Protects providers and our own backend |
| Channel choice | Push first, SMS fallback | Send all channels | Cost and user annoyance |
| Retries | Retry topics with backoff | Sleep in worker | Doesn't block partitions |

---

## 10. Follow-up questions

**Q1. How do you guarantee "order placed" arrives before "order delivered"?**
Partition by `user_id` (or `order_id`) so messages for the same user are processed in order by one consumer. Even then, providers and phones don't guarantee order. Include timestamps, and in the in-app inbox sort by event time. For push, use the same collapse key so the newer one replaces the older.

**Q2. How would you add WhatsApp as a channel?**
Add a `whatsapp.*` set of topics and a worker that calls the WhatsApp Business API through a provider. Templates need pre-approval from Meta, so store an approved template ID. The router and preferences already support new channels as config.

**Q3. How do you track opens and clicks?**
Push: the app reports "opened" with the notification ID. Email: tracking pixel and wrapped links. SMS: shortened links with a click redirect (see file 01). Events go to Kafka, then the analytics store.

**Q4. A user complains they got the same notification 5 times. How do you debug?**
Look up all notifications by `user_id` in the log for that time. Check if the caller sent 5 different idempotency keys (caller bug), if the worker retried (dedupe key missing), or if the user has 5 registered devices (stale tokens for the same physical device after reinstalls).

**Q5. How do you handle scheduled notifications at large scale?**
Store them in a table partitioned by send time bucket (per minute). A scheduler scans the current bucket and enqueues. For crores of scheduled items at the same minute, spread over several minutes or use a distributed scheduler (see the job scheduler design in file 21).

**Q6. How do you keep costs down?**
Push first, SMS only as fallback or for critical. Skip channels when a cheaper one already delivered. Frequency caps. Remove invalid numbers and tokens. Pick providers by cost per operator.

**Q7. Should the caller or the platform decide the channel?**
The platform, using the template defaults and user preferences, with the caller allowed to restrict channels. Centralising this keeps behaviour consistent and stops each team from spamming SMS.

**Q8. How do you send to someone who has never installed the app?**
Push isn't possible. Use SMS or email based on what you have, subject to consent and regulation.

---

## 11. Common mistakes

1. Synchronous calls from the order service to the SMS provider.
2. One queue for everything, so OTPs wait behind campaigns.
3. No idempotency, so retries create duplicate messages.
4. Retrying permanent errors forever.
5. Forgetting user preferences, quiet hours and frequency caps.
6. Assuming one provider never fails.
7. Ignoring that a huge campaign can overload your own backend.
8. Storing everything forever; notification logs need a TTL.

---

## 12. How to run the 45 minutes

| Minute | What to do |
|---|---|
| 0 to 5 | Clarify channels, callers, priorities, scale, preferences |
| 5 to 9 | Requirements; estimates (QPS per channel, storage, cost signal) |
| 9 to 14 | API: send, OTP, campaign, status, preferences |
| 14 to 18 | Data model: templates, prefs, tokens, log |
| 18 to 26 | Architecture diagram; walk OTP flow and campaign flow |
| 26 to 32 | Deep dive: priorities and isolation |
| 32 to 38 | Deep dive: retries, dedupe, provider failover |
| 38 to 42 | Preferences, quiet hours, regulation; scaling table |
| 42 to 45 | Failure handling and summary |

---

## Practise it

1. Draw the architecture from memory in 5 minutes with separate topics per channel and priority.
2. Explain out loud, in 2 minutes, how a message can be duplicated and how you prevent it.
3. Estimate: a campaign to 6 crore users with a 40,000 per second throttle. How long does it take? (Answer: 1,500 seconds, 25 minutes.) What if only 60% are opted in?
4. Role-play: the interviewer says "your SMS provider is down for 20 minutes during a sale". Talk for 3 minutes on what your system does.
5. Variation drill: design only the in-app notification inbox (bell icon with unread count). What changes? (Hint: storage per user, unread counter, real-time updates over WebSocket.)
