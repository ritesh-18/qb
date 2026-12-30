import type { WebhookEvent } from './events';
import { SIGNATURE_HEADER, SignatureError, verifySignature } from './signing';

export interface ReceiverResult {
  status: 200 | 400 | 401;
  duplicate?: boolean;
  error?: string;
}

/**
 * The reference receiver we ship in our SDK. Merchants mount it on their
 * webhook URL. It checks the signature, drops duplicates, and records events.
 */
export class WebhookReceiver {
  readonly received: WebhookEvent[] = [];
  private readonly seen = new Set<string>();

  constructor(
    private readonly secret: string,
    private readonly now: () => number,
    private readonly toleranceSec?: number,
  ) {}

  handle(req: { headers: Record<string, string | undefined>; body: string }): ReceiverResult {
    const header = req.headers[SIGNATURE_HEADER];
    if (!header) return { status: 400, error: 'missing signature header' };

    let event: WebhookEvent;
    try {
      event = JSON.parse(req.body) as WebhookEvent;
    } catch {
      return { status: 400, error: 'body is not JSON' };
    }

    try {
      verifySignature(header, this.secret, JSON.stringify(event), Math.floor(this.now() / 1000), this.toleranceSec);
    } catch (err) {
      if (err instanceof SignatureError) return { status: 401, error: err.message };
      throw err;
    }

    if (this.seen.has(event.id)) return { status: 200, duplicate: true };
    this.seen.add(event.id);
    this.received.push(event);
    return { status: 200 };
  }
}
