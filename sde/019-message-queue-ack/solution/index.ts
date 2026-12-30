export interface ReceivedMessage<T> {
  id: string;
  body: T;
  receiptHandle: string;
  receiveCount: number;
  groupId?: string;
}

export interface QueueOptions<T> {
  now?: () => number;
  visibilityTimeoutMs?: number;
  maxReceives?: number;
  deadLetterQueue?: MessageQueue<T>;
}

export interface EnqueueOptions {
  delayMs?: number;
  groupId?: string;
}

export interface QueueStats {
  visible: number;
  inFlight: number;
  delayed: number;
}

interface Stored<T> {
  id: string;
  body: T;
  groupId?: string;
  visibleAt: number;
  receiveCount: number;
  receipt?: string;
}

export class MessageQueue<T> {
  // Map keeps insertion order, which is our FIFO order. Redelivered messages keep their place.
  private readonly messages = new Map<string, Stored<T>>();
  private readonly receipts = new Map<string, string>(); // receipt handle -> message id
  private readonly now: () => number;
  private readonly visibilityTimeoutMs: number;
  private readonly maxReceives?: number;
  private readonly dlq?: MessageQueue<T>;
  private nextId = 1;
  private nextReceipt = 1;

  constructor(options: QueueOptions<T> = {}) {
    this.now = options.now ?? Date.now;
    this.visibilityTimeoutMs = options.visibilityTimeoutMs ?? 30_000;
    if (!(this.visibilityTimeoutMs > 0)) throw new RangeError('visibilityTimeoutMs must be > 0');
    if ((options.maxReceives === undefined) !== (options.deadLetterQueue === undefined)) {
      throw new RangeError('maxReceives and deadLetterQueue must be set together');
    }
    if (options.maxReceives !== undefined && (!Number.isInteger(options.maxReceives) || options.maxReceives < 1)) {
      throw new RangeError('maxReceives must be an integer >= 1');
    }
    this.maxReceives = options.maxReceives;
    this.dlq = options.deadLetterQueue;
  }

  enqueue(body: T, options: EnqueueOptions = {}): string {
    const delay = options.delayMs ?? 0;
    if (!(delay >= 0)) throw new RangeError('delayMs must be >= 0');
    const id = `m${this.nextId++}`;
    this.messages.set(id, { id, body, groupId: options.groupId, visibleAt: this.now() + delay, receiveCount: 0 });
    return id;
  }

  receive(maxMessages = 1, options: { visibilityTimeoutMs?: number } = {}): ReceivedMessage<T>[] {
    if (!Number.isInteger(maxMessages) || maxMessages < 1) throw new RangeError('maxMessages must be an integer >= 1');
    const timeout = options.visibilityTimeoutMs ?? this.visibilityTimeoutMs;
    const t = this.now();
    const blockedGroups = new Set<string>();
    const out: ReceivedMessage<T>[] = [];

    for (const m of [...this.messages.values()]) {
      if (out.length >= maxMessages) break;
      const visible = m.visibleAt <= t;
      if (m.groupId !== undefined) {
        // In a FIFO group, a message that's in flight or delayed blocks everything behind it.
        if (blockedGroups.has(m.groupId)) continue;
        if (!visible) {
          blockedGroups.add(m.groupId);
          continue;
        }
      } else if (!visible) {
        continue;
      }

      if (this.maxReceives !== undefined && m.receiveCount >= this.maxReceives) {
        this.moveToDeadLetter(m);
        continue;
      }

      if (m.groupId !== undefined) blockedGroups.add(m.groupId);
      if (m.receipt) this.receipts.delete(m.receipt); // the old handle is now stale
      const receipt = `r${this.nextReceipt++}`;
      m.receipt = receipt;
      m.receiveCount++;
      m.visibleAt = t + timeout;
      this.receipts.set(receipt, m.id);
      out.push({ id: m.id, body: m.body, receiptHandle: receipt, receiveCount: m.receiveCount, groupId: m.groupId });
    }
    return out;
  }

  ack(receiptHandle: string): boolean {
    const id = this.receipts.get(receiptHandle);
    if (id === undefined) return false;
    this.receipts.delete(receiptHandle);
    this.messages.delete(id);
    return true;
  }

  /** Give the message back now instead of waiting for the visibility timeout. */
  nack(receiptHandle: string): boolean {
    const id = this.receipts.get(receiptHandle);
    if (id === undefined) return false;
    const m = this.messages.get(id)!;
    this.receipts.delete(receiptHandle);
    m.receipt = undefined;
    m.visibleAt = this.now();
    return true;
  }

  stats(): QueueStats {
    const t = this.now();
    let visible = 0;
    let inFlight = 0;
    let delayed = 0;
    for (const m of this.messages.values()) {
      if (m.visibleAt <= t) visible++;
      else if (m.receipt) inFlight++;
      else delayed++;
    }
    return { visible, inFlight, delayed };
  }

  private moveToDeadLetter(m: Stored<T>): void {
    if (m.receipt) this.receipts.delete(m.receipt);
    this.messages.delete(m.id);
    this.dlq!.enqueue(m.body, { groupId: m.groupId });
  }
}
