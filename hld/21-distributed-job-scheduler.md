# 21 · Distributed job scheduler

**Asked at:** Amazon, Google, Uber, Razorpay, Flipkart, Atlassian, Salesforce, Microsoft · **Level:** SDE-2 · **Time:** 45 to 60 minutes

## What the interviewer is looking for

Every company runs work that should happen later or on a schedule:

- Send an EMI reminder SMS at 9:00 a.m. IST on the 3rd of every month.
- Retry a failed payment webhook in 30 seconds, then 2 minutes, then 10 minutes.
- Generate the daily settlement report at 1:00 a.m.
- Cancel an unpaid order 15 minutes after it was placed.
- Run a machine learning training job every night.

On a single server, you would use `cron`. When that server dies, nothing runs. When you have 1 crore scheduled jobs, one machine cannot track them all. You need a **distributed job scheduler**.

The interviewer wants to see that you can:

- Store jobs durably and find the ones that are **due** efficiently.
- Make sure each run happens **once** (or at least once, with idempotent handlers), even when servers crash.
- Avoid two schedulers both firing the same job (the **double-fire** problem).
- Handle retries, timeouts, priorities and dependencies.
- Scale both the **scheduling** (deciding what is due) and the **execution** (actually running it).

## 1. Clarify requirements

### Questions to ask

| Question | Why it matters |
|---|---|
| One-time delayed jobs, recurring cron jobs, or both? | Recurring jobs need next-run computation. |
| What does a job do? Call an HTTP endpoint, publish a message, run a container? | Changes the executor. |
| How long do jobs run? Milliseconds or hours? | Short jobs suit a queue of workers; long jobs need heartbeats and leases. |
| How precise must timing be? Within 1 second? 1 minute? | Affects polling interval and design. |
| How many jobs scheduled, and how many fire per second at peak? | Sets the scale. |
| Exactly once or at least once? | Exactly once is very hard; usually at least once plus idempotency. |
| Do jobs depend on each other (workflows / DAGs)? | Adds a dependency engine. |
| Multi-tenant? | Need quotas and fairness. |

### Functional requirements

1. Create a job: one-time at a given time, or recurring with a cron expression (`0 9 3 * *` = 9:00 on the 3rd of each month) and a time zone.
2. Job payload: target (HTTP endpoint, queue topic, or container image) plus parameters.
3. Cancel, pause, resume and update jobs.
4. Retries with backoff on failure; maximum attempts; dead-letter after that.
5. Timeouts: kill or mark failed if a run takes too long.
6. View job history: each run with status, start, end, output or error.
7. Optional: simple dependencies (job B after job A succeeds).

### Non-functional requirements

| Property | Target |
|---|---|
| Durability | A created job is never lost. |
| Timeliness | Jobs start within 1 to 2 seconds of their scheduled time at p99 for short delays; within seconds for cron. |
| Run guarantee | At least once. With idempotent handlers, effectively once. No double fire in the normal case. |
| Availability | Scheduler keeps working when any single node or zone fails. |
| Scale | 10 crore scheduled jobs; 50,000 job runs per second at peak. |

### Out of scope

- Building a full workflow language (like Airflow DAG definitions) in depth.
- Container orchestration internals (we can hand containers to Kubernetes).

## 2. Back-of-the-envelope estimates

All numbers are **assumptions**.

### Jobs

- 10 crore (100 million) active scheduled jobs. Mostly one-time delayed jobs (reminders, order timeouts, retries) plus a few lakh recurring ones.
- Average job record: 1 KB (id, schedule, payload, owner, retry policy).
- Storage: 10^8 × 1 KB = **100 GB**. Fits on a few database shards easily.

### Run rate

- Average: assume 1 crore runs per hour = 10^7 / 3,600 ≈ **2,800 runs per second**.
- Peak: many jobs are scheduled at round times. 9:00:00 a.m. for reminders, 00:00 for daily jobs. Assume a 20 times spike for the first minute: about **50,000 runs per second**.
- That spike at round times is an important design point.

### Run history

- Each run record: 300 bytes. 2,800 runs/s × 86,400 = 24 crore runs per day × 300 bytes ≈ **72 GB per day**. Keep 30 days: about 2 TB. Archive older to object storage.

### Workers

- If an average job takes 200 ms of worker time, 50,000 runs/s needs 50,000 × 0.2 = 10,000 concurrent worker slots at peak. Worker pools scale independently from the scheduler.

## 3. API design

### Create job

```
POST /v1/jobs
Headers: Idempotency-Key: 4a1c...
Body:
{
  "name": "emi-reminder-user-123",
  "schedule": { "type": "cron", "expr": "0 9 3 * *", "timezone": "Asia/Kolkata" },
     // or { "type": "once", "runAt": "2026-10-01T09:00:00+05:30" }
     // or { "type": "delay", "seconds": 900 }
  "target": {
    "type": "http",
    "url": "https://notify.internal/send-emi-reminder",
    "method": "POST",
    "body": { "userId": "123" }
  },
  "retry": { "maxAttempts": 5, "backoff": "exponential", "initialDelaySec": 30 },
  "timeoutSec": 60,
  "priority": "normal",
  "concurrencyPolicy": "forbid"     // for recurring: skip if previous run still going
}

Response 201 { "jobId": "j_9f2", "nextRunAt": "2026-11-03T09:00:00+05:30" }
```

### Manage

```
GET    /v1/jobs/{jobId}
PATCH  /v1/jobs/{jobId}            { "schedule": ... } or { "paused": true }
DELETE /v1/jobs/{jobId}
POST   /v1/jobs/{jobId}/trigger    run now, once
GET    /v1/jobs/{jobId}/runs?limit=20
  -> { "runs": [ { "runId": "r_1", "scheduledAt": "...", "startedAt": "...",
                   "endedAt": "...", "status": "SUCCEEDED", "attempt": 1 } ] }
```

### Worker protocol (internal)

For pull-based workers:

```
POST /internal/v1/runs/lease     { "workerId": "w_7", "queues": ["http"], "max": 10 }
  -> [ { "runId": "r_1", "jobId": "j_9f2", "payload": {...}, "leaseUntil": "..." } ]

POST /internal/v1/runs/{runId}/heartbeat   -> extends leaseUntil
POST /internal/v1/runs/{runId}/complete    { "status": "SUCCEEDED" | "FAILED", "error": "..." }
```

## 4. Data model

### Tables (relational, sharded; for example PostgreSQL or MySQL)

**jobs**

| Column | Notes |
|---|---|
| job_id | PK |
| tenant_id | Shard key option |
| schedule_type, cron_expr, timezone, run_at | |
| target (JSON) | |
| retry_policy (JSON), timeout_sec, priority | |
| status | ACTIVE, PAUSED, DELETED |
| next_run_at | When the next run is due; indexed |
| version | For optimistic updates |

**job_runs**

| Column | Notes |
|---|---|
| run_id | PK |
| job_id | Index |
| scheduled_at | The planned time |
| attempt | 1, 2, ... |
| status | PENDING, QUEUED, RUNNING, SUCCEEDED, FAILED, TIMED_OUT, DEAD |
| worker_id, lease_until | For running jobs |
| started_at, ended_at, error | |

Unique index on `(job_id, scheduled_at, attempt)`. This is the key to avoiding duplicate runs: two schedulers trying to create the run for the same job and the same scheduled time will collide on this index, and only one wins.

**The due-time index.** The most important query is: "give me jobs where `next_run_at <= now + 30 s` in my partition". We need an index on `(partition_id, next_run_at)`.

### Why relational

- Job definitions need updates, cancellations and strong consistency.
- The unique index gives us deduplication for free.
- 100 GB of jobs fits on a modest number of shards.
- For very large one-time delay volumes (billions of timers), a wide-column store (Cassandra) with time-bucketed partitions is an alternative (see deep dive 1).

### Redis (optional) for the near-term timer

A Redis **sorted set** per partition, `due:{p}`, with score = run time in epoch ms and member = job id. `ZRANGEBYSCORE due:{p} 0 now` gives due jobs in O(log n + k). Used as a fast in-memory index for the next few minutes only.

## 5. High-level architecture

```mermaid
flowchart LR
    C[Clients / services] --> API[Job API service]
    API --> DB[(Jobs DB, sharded by partition)]
    API --> RZ[(Redis sorted sets: near-term timers)]
    COORD[Coordinator: etcd / ZooKeeper<br/>partition leases] --- SCH
    SCH[Scheduler nodes<br/>each owns some partitions] --> DB
    SCH --> RZ
    SCH --> Q[[Dispatch queues: Kafka / SQS<br/>by priority and type]]
    Q --> W1[HTTP worker pool]
    Q --> W2[Container worker pool -> Kubernetes]
    Q --> W3[Message publisher pool]
    W1 --> DB
    W2 --> DB
    W3 --> DB
    REAP[Reaper: expired leases, timeouts] --> DB
    REAP --> Q
    DB --> HIST[(Run history archive)]
```

### Separating scheduling from execution

This is the most important structural idea.

- **Scheduler nodes** only answer "what is due right now?" and put a run message on a queue. This is lightweight.
- **Workers** pull run messages from queues and execute them. Workers can be scaled, given different hardware, and isolated per job type or tenant.
- The **queue** in the middle absorbs the 9:00 a.m. spike. If workers cannot keep up, runs wait in the queue for a few seconds rather than overwhelming targets.

### Flow 1: create a job

1. API validates, computes `next_run_at` (for cron, in the job's time zone, converted to UTC), assigns a partition (hash of job id modulo, say, 1,024 partitions), and inserts into the DB.
2. If `next_run_at` is within the next few minutes, also add it to the partition's Redis sorted set.

### Flow 2: firing jobs

1. Each scheduler node holds leases on some partitions (from etcd). For example, 1,024 partitions across 16 nodes means each owns 64.
2. Every second, for each owned partition, the node pulls due jobs: from Redis `ZRANGEBYSCORE due:{p} -inf now` (fast path), or from DB `SELECT ... WHERE partition = p AND next_run_at <= now AND status = 'ACTIVE' ORDER BY next_run_at LIMIT 1000` (source of truth).
3. For each due job, in one DB transaction:
   - Insert a `job_runs` row with `(job_id, scheduled_at, attempt=1)`. If the unique index rejects it, someone already fired it; skip.
   - For recurring jobs, compute and update the next `next_run_at`. For one-time jobs, set `next_run_at = NULL`.
4. Publish the run to the dispatch queue (using the **transactional outbox** pattern: write an outbox row in the same transaction, and a relay publishes it, so the DB and queue never disagree).
5. Remove the job from the Redis sorted set (or add its new next time).

### Flow 3: execution

1. A worker takes a run message, marks the run `RUNNING` with `lease_until = now + timeout`, and executes (calls the HTTP endpoint, starts a container, publishes a message).
2. Long jobs send heartbeats to extend the lease.
3. On completion, the worker marks `SUCCEEDED` or `FAILED`, and acks the queue message.
4. On failure with retries left, the worker (or the reaper) creates attempt 2 with `scheduled_at = now + backoff` and puts it back into the timer system.

### Flow 4: reaper

Every few seconds, the reaper finds runs with `status = RUNNING AND lease_until < now`. That means the worker probably died. It marks them `TIMED_OUT` and schedules a retry if allowed.

## 6. Deep dives

### Deep dive 1: finding due jobs efficiently

**Option A: poll the database with an index on `next_run_at`.** Simple and correct. Each scheduler queries its partitions every second. With 1,024 partitions and an index, each query is a cheap range scan. Works well up to thousands of runs per second. The concern is DB load and 1-second precision.

**Option B: two-level design (chosen).** The database is the durable store for all jobs. A **loader** reads jobs due in the next 5 minutes into an in-memory structure (Redis sorted set or an in-process priority queue). The firing loop checks the in-memory structure every 100 ms. This gives sub-second precision without hammering the DB.

**Option C: hierarchical timing wheel.** An in-memory data structure used by Kafka and Netty: an array of slots, each slot is a time tick (say 1 second), holding a list of timers due then. A pointer moves one slot per tick. Adding or firing a timer is O(1). Jobs far in the future go into coarser wheels (minutes, hours) and cascade down. Great for very high volumes of short delays, like retry timers. Must be rebuilt from the DB after a crash.

**Option D: time-bucketed partitions in Cassandra.** For billions of one-time timers, store rows keyed by `(minute_bucket, shard)` with clustering on exact time. At each minute, schedulers read that minute's buckets. Writes are fast and spread; reads are bounded per minute. Used for very high scale delay queues.

**Option E: use a queue with built-in delay** (SQS delay up to 15 minutes, RabbitMQ delayed exchange, Redis sorted set). Fine for short delays, but not for "run on the 3rd of every month".

| Option | Good for | Weakness |
|---|---|---|
| DB polling | Simplicity, up to ~1k/s | DB load, coarse precision |
| DB + in-memory near-term index | Most systems | Two places to keep in sync |
| Timing wheel | Huge volume of short timers | In memory only; rebuild on crash |
| Time-bucketed NoSQL | Billions of one-time timers | More complex queries for edits |

### Deep dive 2: no double fire, and what "exactly once" really means

Two risks: **two schedulers fire the same job**, and **a job runs twice** because of retries.

**Preventing two schedulers from firing the same job:**

1. **Partition ownership with leases.** Each partition is owned by one scheduler at a time (lease in etcd, renewed every few seconds). Only the owner fires jobs in it.
2. **But leases can overlap.** A scheduler may pause (long garbage collection) and not notice its lease expired while a new owner takes over. Both may fire.
3. **The unique index is the fence.** Both try to insert `job_runs (job_id, scheduled_at, attempt=1)`. One succeeds, one gets a duplicate key error and skips. This guarantees at most one run record per scheduled time.
4. Alternative: a **fencing token**. Each lease has an increasing number. The DB rejects writes with an older token.

**Why exactly-once execution is impossible in general.** A worker calls a payment API. The call succeeds, but the worker crashes before marking the run `SUCCEEDED`. The reaper sees an expired lease and retries. The payment API is called twice. We cannot know from outside whether the first call took effect.

**The practical answer: at least once + idempotency.** Every run carries an **idempotency key** = `run_id` (or `job_id + scheduled_at`). Targets use it to ignore duplicates. For example, the notification service stores "already sent for key X". This gives **effectively once** behaviour. Say this clearly in the interview; it is what interviewers want to hear.

### Deep dive 3: the 9:00 a.m. spike and fairness

Many jobs are scheduled at exactly 09:00:00 or 00:00:00. Problems:

- The scheduler must create lakhs of run records in a second.
- Workers and downstream targets (SMS gateway, database) get a burst.

Solutions:

1. **Pre-load**: the loader puts 09:00 jobs into memory at 08:55, so the firing loop just reads from memory.
2. **Batch inserts** into `job_runs` (1,000 rows per statement).
3. **Queue absorbs the burst**: runs are enqueued quickly; workers drain at a rate the targets can handle.
4. **Jitter for jobs that allow it**: an option `"jitterSec": 300` spreads a reminder across 9:00 to 9:05. Many reminder use-cases do not care about exact second.
5. **Per-tenant and per-target rate limits** at the worker layer so one tenant's 50 lakh reminders do not starve another tenant's order timeouts. Use separate queues by priority: `critical` (payment retries, order timeouts), `normal`, `bulk`. Workers pull from critical first, with weights so bulk is not starved.

### Deep dive 4: recurring jobs, time zones and missed runs

- **Compute the next run in the job's time zone.** "9:00 a.m. every day in Asia/Kolkata" is always 03:30 UTC because IST has no daylight saving. But "9:00 a.m. in America/New_York" shifts in UTC twice a year. Store the cron expression and time zone, compute each next time with a proper library, and store `next_run_at` in UTC.
- **DST edge cases:** a 2:30 a.m. job on the day clocks jump from 2:00 to 3:00 does not exist that day. Pick a rule (run at 3:00, or skip) and document it.
- **Missed runs:** if the scheduler was down from 09:00 to 09:20, what happens to the 09:00, 09:05, 09:10 and 09:15 runs of a "every 5 minutes" job? Options: run all missed (catch-up), run only the latest, or skip. Make it a per-job **misfire policy**. Default: run once now.
- **Overlap:** if a recurring job's previous run is still going, `concurrencyPolicy` decides: allow, forbid (skip this run), or replace (cancel old, start new). Kubernetes CronJob uses these same three options.

## 7. Scaling and bottlenecks

**Scheduler.** Scale by partitions. 1,024 logical partitions let you go from 2 to 100 scheduler nodes by reassigning leases, without changing job data. Rebalancing happens automatically when nodes join or leave.

**Database.** Shard jobs by partition id. Each shard handles index range scans for its partitions plus run inserts. At 50,000 runs/s peak, spread over 16 shards, each handles about 3,000 inserts/s, which is fine with batching.

**Run history.** Write-heavy and grows fast. Keep recent runs (7 days) in the main DB, move older to a cheaper store (Cassandra, or Parquet on object storage) for audit queries.

**Workers.** Stateless, autoscale on queue depth. Separate pools per job type (HTTP, container, message). Long-running container jobs go to Kubernetes as `Job` objects.

**Hot tenants.** Quotas per tenant: max jobs, max runs per minute. Separate queues for large tenants.

**Redis near-term index.** Partitioned the same way as the DB. If Redis is lost, rebuild from the DB (it holds only the next few minutes).

## 8. Reliability and failure handling

| Failure | Impact | Handling |
|---|---|---|
| Scheduler node dies | Its partitions stop firing | Leases expire in ~10 s; other nodes take over and fire anything overdue. A few seconds of delay. |
| Two schedulers think they own a partition | Possible double fire | Unique index on runs or fencing tokens stop duplicates. |
| Worker dies mid-job | Run stuck in RUNNING | Reaper detects expired lease, retries with same idempotency key. |
| Target service is down | Runs fail | Exponential backoff with jitter: 30 s, 1 min, 2 min, 4 min... After max attempts, dead-letter and alert the owner. Circuit breaker per target to stop hammering it. |
| Queue is down | Cannot dispatch | Outbox rows pile up in DB; relay publishes when queue returns. Runs are late, not lost. |
| Database shard down | Jobs in that shard cannot fire or be created | Failover to replica. Other shards unaffected. |
| Bad job definition loops (e.g. cron every second by mistake) | Floods targets | Minimum interval validation; per-job rate limit; auto-pause after N consecutive failures. |
| Clock skew between scheduler nodes | Early or late fire | Use NTP; firing uses DB or coordinator time where possible; tolerate small skew because runs are deduplicated by scheduled_at, not by actual time. |

**Observability:** track scheduling lag (actual start minus scheduled time) as the key metric, alongside queue depth, success rate per job type and dead-letter count. Alert when p99 lag exceeds, say, 5 seconds.

## 9. Trade-offs and alternatives

| Decision | Choice | Alternative | Why |
|---|---|---|---|
| Architecture | Scheduler separate from workers, queue between | Scheduler runs jobs itself | Independent scaling, spike absorption |
| Durable store | Sharded SQL | Cassandra | Updates, cancellations and unique constraints; Cassandra if billions of timers |
| Due-job lookup | DB + near-term in-memory index | DB polling only | Precision without DB load |
| Ownership | Partition leases in etcd | Single leader scheduler | Scales horizontally; single leader is a bottleneck |
| Run guarantee | At least once + idempotency keys | Exactly once | Exactly once is not achievable across external calls |
| Dispatch | Outbox + queue | Direct publish | Avoids DB/queue inconsistency |
| Retries | Exponential backoff + jitter + DLQ | Fixed interval | Avoids retry storms against a recovering service |

## 10. Follow-up questions

**1. How would you support job dependencies (B runs after A)?**
Model a workflow as a DAG (directed acyclic graph). When A succeeds, the completion handler checks which jobs depend on A and whether all their other dependencies are done; if so, it enqueues them. Store per-workflow-run state. For complex needs, use Airflow, Temporal or Step Functions.

**2. How do you cancel a job that is already running?**
Mark the run `CANCEL_REQUESTED`. Workers check this on each heartbeat and stop. For containers, delete the Kubernetes Job. The target should be cancellation-safe.

**3. How do you handle 1 crore jobs all scheduled for midnight?**
Pre-load into memory before midnight, batch-insert runs, enqueue into a bulk queue, drain at a controlled rate, and encourage jitter. Monitor lag. Critical jobs use a separate high-priority queue so they are not stuck behind bulk.

**4. Why not just use cron on a few servers?**
No failover (if the server dies, jobs do not run), no central view of history, hard to scale to crores of jobs, no retries or idempotency. Fine for 10 internal maintenance tasks, not for a product feature.

**5. How do you implement "cancel this order if not paid in 15 minutes"?**
Create a one-time delayed job at order creation with `delay = 900s` and an idempotency key `order_id`. When it fires, the handler checks whether the order is still unpaid before cancelling (the order may have been paid meanwhile). If paid earlier, the order service can delete the job, but the check in the handler is what makes it safe.

**6. How precise can this be?**
With an in-memory near-term index checked every 100 ms and enough workers, start latency of under 1 second at p99 is realistic. If someone needs millisecond precision, that is a real-time system, not a job scheduler.

**7. How would you make the scheduler multi-region?**
Option 1: each job is homed in one region; that region's scheduler fires it. If the region fails, another region takes over its partitions from a replicated DB, accepting a brief delay and relying on idempotency. Option 2: active-active with a global DB like Spanner and global leases, which is more complex. Start with option 1.

**8. How do you stop a broken job from retrying forever?**
Max attempts, then dead-letter queue with an alert to the owner. Auto-pause recurring jobs after N consecutive failures. A circuit breaker per target endpoint.

## 11. Common mistakes

- Having scheduler nodes also run long jobs, so one slow job blocks firing of others.
- Claiming exactly-once execution without explaining idempotency.
- A single leader scheduler with no failover, or many schedulers with no deduplication.
- Polling the whole jobs table every second without an index on `next_run_at`.
- Storing cron times only in UTC and ignoring time zones and DST.
- No plan for the spike at round times.
- Retries without backoff and jitter, which hammer a recovering service.
- Publishing to the queue and writing to the DB separately, so they can disagree (use an outbox).

## 12. How to run the 45 minutes

| Minutes | What to do |
|---|---|
| 0 to 5 | Clarify: one-time vs recurring, job types, timing precision, scale, at-least-once vs exactly-once. |
| 5 to 9 | Estimates: number of jobs, storage, average and peak runs per second, the round-time spike. |
| 9 to 13 | APIs: create, manage, run history, worker lease/heartbeat/complete. |
| 13 to 17 | Data model: jobs with next_run_at index, job_runs with unique (job_id, scheduled_at, attempt). |
| 17 to 25 | Architecture: API, DB, scheduler with partition leases, near-term index, outbox, queues, workers, reaper. Walk the flows. |
| 25 to 37 | Deep dives: finding due jobs (4 min), no double fire and idempotency (4 min), spike and fairness (2 min), time zones and misfires (2 min). |
| 37 to 42 | Scaling and failure table. |
| 42 to 45 | Trade-offs and follow-ups. |

## Practise it

1. Draw the architecture from memory and point at the line that separates scheduling from execution. Explain why it matters.
2. Explain to a friend, in under 2 minutes, why exactly-once execution is impossible and what you do instead.
3. Sketch a hierarchical timing wheel with 60 one-second slots and 60 one-minute slots. Show where a timer for 90 seconds from now goes, and how it moves.
4. Work through this case: scheduler A pauses for 15 seconds at 09:00:00 while B takes over its partition. Both resume. What stops the EMI reminder from being sent twice?
5. Write the retry schedule for 5 attempts with exponential backoff starting at 30 seconds and up to 20% jitter. What is the latest the 5th attempt can start?
6. Do a timed mock. Ask your partner to add "jobs must run in order per user" at minute 25, and practise adapting (hint: partition by user and process each user's runs sequentially).
