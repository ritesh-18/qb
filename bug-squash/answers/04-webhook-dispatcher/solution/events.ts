export interface WebhookEvent {
  id: string;
  type: string;
  /** Epoch ms. */
  createdAt: number;
  data: Record<string, unknown>;
}

export interface Endpoint {
  id: string;
  url: string;
  /** Event types to send, or ['*'] for all. */
  events: string[];
  /**
   * Signing secrets, newest first. Normally one. During a secret rotation
   * there are two, and every delivery is signed with both.
   */
  secrets: string[];
  enabled: boolean;
}

export type DeliveryStatus = 'pending' | 'delivered' | 'dead';

export interface Delivery {
  id: string;
  eventId: string;
  endpointId: string;
  /** The exact bytes we send. Signatures are computed over this string. */
  body: string;
  status: DeliveryStatus;
  attempts: number;
  createdAt: number;
  nextAttemptAt: number;
  lastStatus?: number;
  lastError?: string;
}

export interface HttpRequest {
  url: string;
  headers: Record<string, string>;
  body: string;
}

export interface HttpResponse {
  status: number;
}

/** Sends one HTTP request. Rejects on network errors and timeouts. */
export type Transport = (req: HttpRequest) => Promise<HttpResponse>;

/**
 * Compact JSON with every non-ASCII character escaped as \uXXXX, so the body
 * is plain ASCII on the wire and no proxy can re-encode it.
 */
export function serializeEvent(event: WebhookEvent): string {
  return JSON.stringify(event).replace(
    /[\u0080-\uffff]/g,
    (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'),
  );
}
