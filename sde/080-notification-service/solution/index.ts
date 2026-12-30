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

export interface Preferences {
  optOut?: Channel[];
  quietHours?: { start: number; end: number }; // UTC hours, start inclusive, end exclusive
}

export interface DeadLetter {
  request: SendRequest;
  attempts: Attempt[];
  error: string;
  at: number;
}

export interface NotificationOptions {
  senders: Record<Channel, Sender>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
  baseDelayMs?: number;
  dedupeWindowMs?: number;
  rateLimit?: { max: number; windowMs: number };
}

export class TemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TemplateError';
  }
}

const ADDRESS: Record<Channel, keyof User> = { email: 'email', sms: 'phone', push: 'pushToken' };

export class NotificationService {
  private readonly users = new Map<string, User>();
  private readonly templates = new Map<string, TemplateSet>();
  private readonly prefs = new Map<string, Preferences>();
  private readonly sentKeys = new Map<string, number>(); // dedupeKey → when it was sent
  private readonly inFlight = new Set<string>(); // dedupe keys being sent right now
  private readonly sentTimes = new Map<string, number[]>(); // userId → send times (rate limit)
  private dlq: DeadLetter[] = [];
  private readonly senders: Record<Channel, Sender>;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly dedupeWindowMs: number;
  private readonly rateLimit?: { max: number; windowMs: number };

  constructor(options: NotificationOptions) {
    this.senders = options.senders;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.maxRetries = options.maxRetries ?? 0;
    this.baseDelayMs = options.baseDelayMs ?? 100;
    this.dedupeWindowMs = options.dedupeWindowMs ?? 3_600_000;
    this.rateLimit = options.rateLimit;
  }

  addUser(user: User): void {
    this.users.set(user.id, { ...user });
  }

  registerTemplate(name: string, templates: TemplateSet): void {
    this.templates.set(name, { ...templates });
  }

  /** Replace {{ key }} with data[key]. A missing key is a bug in the caller, so it throws. */
  render(template: string, channel: Channel, data: Record<string, string | number> = {}): string {
    const set = this.templates.get(template);
    if (!set) throw new TemplateError(`unknown template ${template}`);
    const body = set[channel];
    if (body === undefined) throw new TemplateError(`template ${template} has no ${channel} version`);
    return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
      if (!(key in data)) throw new TemplateError(`missing value for {{${key}}} in ${template}`);
      return String(data[key]);
    });
  }

  // ------------------------------------------------------------ L2

  setPreferences(userId: string, prefs: Preferences): void {
    this.user(userId);
    this.prefs.set(userId, { ...prefs });
  }

  // ------------------------------------------------------------ send

  async send(req: SendRequest): Promise<SendResult> {
    const user = this.user(req.userId);
    if (!this.templates.has(req.template)) throw new TemplateError(`unknown template ${req.template}`);
    const critical = req.priority === 'critical';
    const t = this.now();

    // L3: dedupe. A key counts while it's being sent, and for the window after it was sent.
    const key = req.dedupeKey;
    if (key !== undefined) {
      const at = this.sentKeys.get(key);
      if (this.inFlight.has(key) || (at !== undefined && at > t - this.dedupeWindowMs)) {
        return { status: 'duplicate', attempts: [], skipped: [] };
      }
    }

    // L3: rate limit per user, sliding window over successful sends. Critical messages bypass it.
    if (this.rateLimit && !critical) {
      const { max, windowMs } = this.rateLimit;
      const recent = (this.sentTimes.get(user.id) ?? []).filter((x) => x > t - windowMs);
      this.sentTimes.set(user.id, recent);
      if (recent.length >= max) return { status: 'rate_limited', attempts: [], skipped: [] };
    }

    if (key !== undefined) this.inFlight.add(key);
    try {
      const result = await this.deliver(user, req, critical);
      if (result.status === 'sent') {
        if (key !== undefined) this.sentKeys.set(key, this.now());
        if (!critical) {
          // Critical messages neither check nor use up the user's rate limit.
          const times = this.sentTimes.get(user.id) ?? [];
          times.push(this.now());
          this.sentTimes.set(user.id, times);
        }
      } else if (result.attempts.length > 0) {
        // Something was really tried and failed: keep it for a later retry.
        const last = result.attempts[result.attempts.length - 1]!;
        this.dlq.push({ request: { ...req }, attempts: result.attempts, error: last.error ?? 'failed', at: this.now() });
      }
      return result;
    } finally {
      if (key !== undefined) this.inFlight.delete(key);
    }
  }

  // ------------------------------------------------------------ L3

  deadLetters(): DeadLetter[] {
    return this.dlq.map((d) => ({ ...d, attempts: [...d.attempts] }));
  }

  /** Take everything out of the DLQ and send it again. Failures go back in. */
  async redriveDeadLetters(): Promise<SendResult[]> {
    const items = this.dlq;
    this.dlq = [];
    const results: SendResult[] = [];
    for (const item of items) results.push(await this.send(item.request));
    return results;
  }

  // ------------------------------------------------------------ internals

  private user(id: string): User {
    const u = this.users.get(id);
    if (!u) throw new Error(`unknown user ${id}`);
    return u;
  }

  private inQuietHours(userId: string): boolean {
    const q = this.prefs.get(userId)?.quietHours;
    if (!q) return false;
    const hour = new Date(this.now()).getUTCHours();
    // A window like 22 → 7 wraps past midnight.
    return q.start <= q.end ? hour >= q.start && hour < q.end : hour >= q.start || hour < q.end;
  }

  private async deliver(user: User, req: SendRequest, critical: boolean): Promise<SendResult> {
    const channels = Array.isArray(req.channel) ? req.channel : [req.channel];
    const attempts: Attempt[] = [];
    const skipped: SendResult['skipped'] = [];
    const prefs = this.prefs.get(user.id);
    const set = this.templates.get(req.template)!;

    for (const channel of channels) {
      const address = user[ADDRESS[channel]];
      if (prefs?.optOut?.includes(channel)) skipped.push({ channel, reason: 'opted_out' });
      else if (channel !== 'email' && !critical && this.inQuietHours(user.id)) skipped.push({ channel, reason: 'quiet_hours' });
      else if (!address) skipped.push({ channel, reason: 'no_address' });
      else if (set[channel] === undefined) skipped.push({ channel, reason: 'no_template' });
      else {
        const message = this.render(req.template, channel, req.data);
        for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
          if (attempt > 0) await this.sleep(this.baseDelayMs * 2 ** (attempt - 1)); // 100, 200, 400 …
          try {
            await this.senders[channel](address, message);
            attempts.push({ channel, ok: true });
            return { status: 'sent', channel, attempts, skipped };
          } catch (err) {
            attempts.push({ channel, ok: false, error: err instanceof Error ? err.message : String(err) });
          }
        }
      }
    }
    return { status: 'failed', attempts, skipped };
  }
}
