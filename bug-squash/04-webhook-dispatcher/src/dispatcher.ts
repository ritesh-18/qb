import { type Delivery, type Endpoint, type Transport, type WebhookEvent, serializeEvent } from './events';
import { SIGNATURE_HEADER, signatureHeader } from './signing';
import { backoffMs, classify, mulberry32 } from './retry-policy';

export interface DispatcherOptions {
  now: () => number;
  /** Total attempts per delivery, including the first. */
  maxAttempts?: number;
  rng?: () => number;
}

export class Dispatcher {
  private readonly endpoints = new Map<string, Endpoint>();
  private readonly deliveries: Delivery[] = [];
  private readonly now: () => number;
  private readonly maxAttempts: number;
  private readonly rng: () => number;
  private seq = 0;

  constructor(
    private readonly transport: Transport,
    opts: DispatcherOptions,
  ) {
    this.now = opts.now;
    this.maxAttempts = opts.maxAttempts ?? 8;
    this.rng = opts.rng ?? mulberry32(42);
  }

  addEndpoint(endpoint: Endpoint): void {
    if (endpoint.secrets.length === 0) throw new Error(`endpoint ${endpoint.id} has no signing secret`);
    this.endpoints.set(endpoint.id, endpoint);
  }

  /** Queues one delivery per enabled endpoint that wants this event type. */
  publish(event: WebhookEvent): Delivery[] {
    const body = serializeEvent(event);
    const now = this.now();
    const created: Delivery[] = [];
    for (const ep of this.endpoints.values()) {
      if (!ep.enabled) continue;
      if (!ep.events.includes('*') && !ep.events.includes(event.type)) continue;
      const d: Delivery = {
        id: `dl_${++this.seq}`,
        eventId: event.id,
        endpointId: ep.id,
        body,
        status: 'pending',
        attempts: 0,
        createdAt: now,
        nextAttemptAt: now,
      };
      this.deliveries.push(d);
      created.push(d);
    }
    return created;
  }

  /** Sends every delivery that is due, one at a time. A scheduler calls this every few seconds. */
  async tick(): Promise<number> {
    const now = this.now();
    const due = this.deliveries.filter((d) => d.status === 'pending' && d.nextAttemptAt <= now);
    for (const d of due) await this.attempt(d, now);
    return due.length;
  }

  get(id: string): Delivery | undefined {
    return this.deliveries.find((d) => d.id === id);
  }

  deadLetters(): Delivery[] {
    return this.deliveries.filter((d) => d.status === 'dead');
  }

  /** Manual "resend" from the dashboard. */
  redeliver(id: string): void {
    const d = this.get(id);
    if (!d || d.status !== 'dead') throw new Error(`delivery ${id} is not in the dead-letter queue`);
    d.status = 'pending';
    d.attempts = 0;
    d.nextAttemptAt = this.now();
  }

  private async attempt(d: Delivery, now: number): Promise<void> {
    const ep = this.endpoints.get(d.endpointId);
    if (!ep || !ep.enabled) {
      d.status = 'dead';
      d.lastError = 'endpoint removed or disabled';
      return;
    }

    const ts = Math.floor(now / 1000);
    d.attempts++;
    let status: number;
    try {
      const res = await this.transport({
        url: ep.url,
        headers: {
          'content-type': 'application/json',
          'x-webhook-id': d.eventId,
          [SIGNATURE_HEADER]: signatureHeader(ep.secrets, ts, d.body),
        },
        body: d.body,
      });
      status = res.status;
      delete d.lastError;
    } catch (err) {
      status = 0;
      d.lastError = err instanceof Error ? err.message : String(err);
    }
    d.lastStatus = status;

    const outcome = classify(status);
    if (outcome === 'delivered') {
      d.status = 'delivered';
      return;
    }
    if (outcome === 'fail' || d.attempts > this.maxAttempts) {
      d.status = 'dead';
      return;
    }
    d.nextAttemptAt = d.createdAt + backoffMs(d.attempts, this.rng);
  }
}
