// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Channel = 'email' | 'sms' | 'push';
export type Sender = (to: string, message: string) => Promise<void>;
export type Priority = 'normal' | 'critical';

export interface User {
  id: string;
  email?: string;
  phone?: string;
  pushToken?: string;
}

export type TemplateSet = Partial<Record<Channel, string>>;

export interface SendRequest {
  userId: string;
  template: string;
  data?: Record<string, string | number>;
  channel: Channel | Channel[]; // an array is a fallback order (L2)
  priority?: Priority; // L2
  dedupeKey?: string; // L3
}

export interface Attempt {
  channel: Channel;
  ok: boolean;
  error?: string;
}

export type SkipReason = 'opted_out' | 'quiet_hours' | 'no_address' | 'no_template';

export interface SendResult {
  status: 'sent' | 'failed' | 'duplicate' | 'rate_limited';
  channel?: Channel;
  attempts: Attempt[];
  skipped: Array<{ channel: Channel; reason: SkipReason }>;
}

// L2
export interface Preferences {
  optOut?: Channel[];
  quietHours?: { start: number; end: number }; // UTC hours, start inclusive, end exclusive
}

// L3
export interface DeadLetter {
  request: SendRequest;
  attempts: Attempt[];
  error: string;
  at: number;
}

export interface NotificationOptions {
  senders: Record<Channel, Sender>;
  now?: () => number; // L2
  sleep?: (ms: number) => Promise<void>; // L3
  maxRetries?: number; // L3
  baseDelayMs?: number; // L3
  dedupeWindowMs?: number; // L3
  rateLimit?: { max: number; windowMs: number }; // L3
}

export class TemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TemplateError';
  }
}

export class NotificationService {
  constructor(options: NotificationOptions) {
    throw new Error('TODO: implement NotificationService');
  }

  addUser(user: User): void {
    throw new Error('TODO');
  }

  registerTemplate(name: string, templates: TemplateSet): void {
    throw new Error('TODO');
  }

  render(template: string, channel: Channel, data: Record<string, string | number> = {}): string {
    throw new Error('TODO');
  }

  async send(req: SendRequest): Promise<SendResult> {
    throw new Error('TODO');
  }

  // L2
  setPreferences(userId: string, prefs: Preferences): void {
    throw new Error('TODO');
  }

  // L3
  deadLetters(): DeadLetter[] {
    throw new Error('TODO');
  }

  async redriveDeadLetters(): Promise<SendResult[]> {
    throw new Error('TODO');
  }
}
