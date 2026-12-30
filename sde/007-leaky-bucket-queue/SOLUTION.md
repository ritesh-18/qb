# 007 · Leaky bucket request shaper: Solution and analysis

## Why interviewers ask this

- **It's the other half of rate limiting.** A token bucket says "no" to excess traffic. A leaky bucket says "wait". Interviewers want you to know which to use: reject at a public API edge, queue in front of a fragile dependency such as a payment gateway, an SMS provider or a legacy database that falls over above a fixed request rate.
- **It tests queue design.** A fast FIFO in JavaScript isn't just an array with `shift()`. Interviewers like to see you notice that.
- **L3 is a scheduling question in disguise.** Priority plus round-robin fairness is how network routers, job schedulers and multi-tenant SaaS systems stop one noisy customer from slowing everyone else down. It's a common "now make it fair" follow-up.

**At SDE-2 level, they expect you to:** explain shaping versus policing, build L1 and L2 quickly, and design a fair scheduler for L3 with clear rules about who goes next.

## The key idea

```
 submit() ──►  ┌─────────┐
 submit() ──►  │  queue  │  (bounded by maxQueue: when full, reject)
 submit() ──►  │         │
               └────┬────┘
                    │ tick(): at most leakPerTick items
                    ▼
              steady output
```

However bursty the input, the output never goes above `leakPerTick` per tick. That's **traffic shaping**: changing the shape of traffic rather than dropping it. A token bucket that rejects is **traffic policing**.

Driving it with `tick()` instead of an internal timer keeps the class pure and testable. In production a `setInterval` calls `tick()` and sends the released items on.

### L3: levels of round-robin queues

```
priority 10:  web  -> [checkout]
priority 0:   etl  -> [b2, b3, b4]          rotation: etl, mobile
              mobile -> [m1]

tick 1: highest level with items is 10 -> checkout
tick 2: level 0, first in rotation is etl -> b2, etl goes to the back
tick 3: level 0, mobile -> m1, mobile is empty and leaves
tick 4: level 0, etl -> b3
```

A JavaScript `Map` keeps insertion order, so it can be the rotation itself: take the first entry, delete it, and `set` it again if the client still has items. Deleting and re-adding puts it at the back. Each step is O(1).

## L1 → L2 → L3: how the design grows

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | FIFO queue, `tick()` | A queue with a head index, so removing from the front is O(1). |
| L2 | `maxQueue`, stats | Reject at the door when full. Count accepted, rejected and released. |
| L3 | priorities, per-client round-robin | `Map<priority, Map<client, Queue>>`. Pick the highest level, then the first client in that level's rotation. |

### Why bound the queue at all?

An unbounded queue turns overload into unbounded latency and, eventually, running out of memory. If requests arrive faster than they leak out, the queue grows forever and every request waits longer than the client is willing to wait. A full queue should reject quickly (HTTP 503 or 429) so the client can back off or go elsewhere. This is called **back-pressure**.

### Strict priority can starve

With strict priority, a steady stream of high-priority work means low-priority work never runs. That's fine when low priority really means "only when idle" (analytics, batch jobs). If it isn't, use **weighted fair queuing**: each level gets a share of the ticks (for example 70/20/10) instead of absolute precedence. Mention this. It's the natural next question.

### Why round-robin per client

Without it, one client that submits 10,000 items puts everyone else behind them in the queue. Round-robin gives each active client an equal share of the output, no matter how much each one submits. Weighted versions (deficit round-robin) give paying customers a bigger share.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
submit(item: T, opts: SubmitOptions = {}): boolean {
  const priority = opts.priority ?? 0;
  if (!Number.isFinite(priority)) throw new RangeError('priority must be a finite number');
  if (this.count >= this.maxQueue) { this.rejected++; return false; }
  const client = opts.client ?? '';
  let level = this.levels.get(priority);
  if (!level) { level = new Map(); this.levels.set(priority, level); }
  let q = level.get(client);
  if (!q) { q = new Queue<T>(); level.set(client, q); }   // joins the back of the rotation
  q.push(item);
  this.count++; this.accepted++;
  return true;
}

private takeOne(): T {
  const priority = Math.max(...this.levels.keys());
  const level = this.levels.get(priority)!;
  const [client, q] = level.entries().next().value as [string, Queue<T>];
  const item = q.shift();
  level.delete(client);
  if (q.size > 0) level.set(client, q);                  // back of the rotation
  if (level.size === 0) this.levels.delete(priority);
  this.count--; this.released++;
  return item;
}
```

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `submit` | O(1) | |
| `tick` | O(leakPerTick × P) | P = number of distinct priorities in use, usually a handful. A heap of priorities would make it O(log P). |
| `size`, `stats` | O(1) | |
| Space | O(items + clients) | |

## Common mistakes

1. **`Array.shift()` on a large array**, which is O(n) per call and O(n²) to drain.
2. **No bound on the queue**, which turns overload into ever-growing latency and memory use.
3. **Releasing everything on a tick** instead of at most `leakPerTick`, which defeats the purpose.
4. **Round-robin that restarts from the first client every tick**, so the first client gets more than its share.
5. **Leaving empty clients in the rotation**, which wastes turns and leaks memory for clients that left.
6. **Sorting the whole queue by priority on every submit.** That's O(n log n) per item, and it loses FIFO order within a priority unless the sort is stable.
7. **Doing work inside the bucket.** The bucket decides *when* items go out. The caller decides what to do with them. Keep it pure.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| at most leakPerTick per tick, FIFO | The basic contract (mistake 3). |
| smooths a burst | 10 items become 3, 3, 3, 1. |
| 100k items quickly | Mistake 1. |
| rejects when full, accepts after a tick | Back-pressure (mistake 2). |
| stats | Every item is counted exactly once. |
| higher priorities first | Strict priority, FIFO inside a priority. |
| round-robin between clients | The noisy client can't starve the quiet one (mistake 4). |
| a client leaves and rejoins at the back | The exact rotation rule (mistake 5). |
| a new high-priority item jumps ahead | Priority applies to items already queued. |
| maxQueue counts across everything | The bound is global. |

## How to test

```bash
cd practice/sde
npm test -- 007
npx vitest 007                  # watch mode
npx vitest run 007 -t "L2"      # one level
npm run test:solution -- 007
```

## Follow-up questions to expect

- **"Leaky bucket or token bucket?"** A token bucket allows bursts and rejects the rest, which suits API quotas. A leaky bucket smooths output to a constant rate and makes requests wait, which suits protecting a downstream service with a hard limit. Nginx's `limit_req` is a leaky bucket: its `burst` setting is the queue size, and `nodelay` makes it act more like a token bucket.
- **"How long can a request wait?"** At most about `maxQueue / leakPerTick` ticks. Choose `maxQueue` from the latency you can accept, not from memory. If clients time out after 2 seconds and you release 50 per second, a queue longer than 100 only holds requests that will be abandoned anyway.
- **"Requests whose client already gave up are still in the queue."** Give each item a deadline and drop expired items when they reach the front, instead of sending them on. This saves downstream capacity for requests someone is still waiting for.
- **"How would you do this across several servers?"** Give each server its share of the rate (total rate / number of servers), or put a real queue (SQS, RabbitMQ, Kafka) in front of the downstream service and run consumers at a fixed rate. The queue becomes the bucket.
- **"Make the fairness weighted."** Use deficit round-robin: each client gets a quantum per round (say 3 for premium, 1 for free) and may send up to that many items before moving to the back. Unused quantum carries over, so clients with uneven item sizes are still treated fairly.
