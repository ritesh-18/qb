import type { HttpRequest, HttpResponse, Transport, WebhookEvent, Endpoint } from '../src/index';

export const T0 = Date.UTC(2026, 9, 20, 6, 30); // 20 Oct 2026, 12:00 IST

/** A transport that answers from a script: a status number, or 'network' to throw. */
export function scriptedTransport(script: Array<number | 'network'>, fallback = 200) {
  const requests: HttpRequest[] = [];
  const transport: Transport = async (req) => {
    requests.push(req);
    const next = script.shift() ?? fallback;
    if (next === 'network') throw new Error('ECONNRESET');
    return { status: next } satisfies HttpResponse;
  };
  return { transport, requests };
}

export function event(id: string, data: Record<string, unknown> = {}, type = 'payment.captured'): WebhookEvent {
  return { id, type, createdAt: T0, data };
}

export function endpoint(id: string, overrides: Partial<Endpoint> = {}): Endpoint {
  return { id, url: `https://${id}.example.in/webhooks`, events: ['*'], secrets: ['whsec_test_1'], enabled: true, ...overrides };
}
