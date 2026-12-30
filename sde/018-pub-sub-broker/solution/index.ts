export type Handler<T> = (message: T, topic: string) => unknown;

export interface SubscribeOptions<T> {
  bufferSize?: number;
  onDrop?: (message: T, topic: string) => void;
}

export interface SubscriptionStats {
  delivered: number;
  dropped: number;
  failed: number;
  pending: number;
}

export interface Subscription {
  readonly pattern: string;
  unsubscribe(): void;
  stats(): SubscriptionStats;
}

function splitWords(s: string, allowWildcards: boolean): string[] {
  if (typeof s !== 'string' || s.length === 0) throw new RangeError('topic must be a non-empty string');
  const words = s.split('.');
  for (const w of words) {
    if (w.length === 0) throw new RangeError(`empty word in "${s}"`);
    const hasWildcard = w.includes('*') || w.includes('#');
    if (hasWildcard && (!allowWildcards || (w !== '*' && w !== '#'))) {
      throw new RangeError(`invalid wildcard use in "${s}"`);
    }
  }
  return words;
}

/** AMQP topic matching: `*` = exactly one word, `#` = zero or more words. */
function matchWords(p: string[], t: string[]): boolean {
  // memo[i][j]: does p[i..] match t[j..]? Keeps `#`-heavy patterns from going exponential.
  const memo = new Map<number, boolean>();
  const go = (i: number, j: number): boolean => {
    const key = i * (t.length + 1) + j;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    let result: boolean;
    if (i === p.length) result = j === t.length;
    else if (p[i] === '#') result = go(i + 1, j) || (j < t.length && go(i, j + 1));
    else if (j === t.length) result = false;
    else result = (p[i] === '*' || p[i] === t[j]) && go(i + 1, j + 1);
    memo.set(key, result);
    return result;
  };
  return go(0, 0);
}

export function topicMatches(pattern: string, topic: string): boolean {
  return matchWords(splitWords(pattern, true), splitWords(topic, false));
}

class Sub<T> implements Subscription {
  readonly words: string[];
  private readonly buffer: { message: T; topic: string }[] = [];
  private busy = false;
  active = true;
  private delivered = 0;
  private dropped = 0;
  private failed = 0;

  constructor(
    readonly pattern: string,
    private readonly handler: Handler<T>,
    private readonly bufferSize: number,
    private readonly onDrop: ((message: T, topic: string) => void) | undefined,
    private readonly remove: (s: Sub<T>) => void,
  ) {
    this.words = splitWords(pattern, true);
  }

  offer(message: T, topic: string): void {
    this.buffer.push({ message, topic });
    if (this.buffer.length > this.bufferSize) {
      const old = this.buffer.shift()!; // drop-oldest: fresh data beats stale data
      this.dropped++;
      this.onDrop?.(old.message, old.topic);
    }
    this.drain();
  }

  /** Deliver one message at a time. Sync handlers drain immediately; async ones apply backpressure. */
  private drain(): void {
    while (!this.busy && this.active && this.buffer.length > 0) {
      const { message, topic } = this.buffer.shift()!;
      this.delivered++;
      let result: unknown;
      try {
        result = this.handler(message, topic);
      } catch {
        this.failed++;
        continue;
      }
      if (result instanceof Promise) {
        this.busy = true;
        result.then(
          () => this.settle(),
          () => {
            this.failed++;
            this.settle();
          },
        );
      }
    }
  }

  private settle(): void {
    this.busy = false;
    this.drain();
  }

  unsubscribe(): void {
    if (!this.active) return;
    this.active = false;
    this.buffer.length = 0;
    this.remove(this);
  }

  stats(): SubscriptionStats {
    return { delivered: this.delivered, dropped: this.dropped, failed: this.failed, pending: this.buffer.length };
  }
}

export class Broker<T = unknown> {
  private subs: Sub<T>[] = [];

  subscribe(pattern: string, handler: Handler<T>, options: SubscribeOptions<T> = {}): Subscription {
    const bufferSize = options.bufferSize ?? Infinity;
    if (bufferSize !== Infinity && (!Number.isInteger(bufferSize) || bufferSize < 1)) {
      throw new RangeError('bufferSize must be an integer >= 1');
    }
    const sub = new Sub<T>(pattern, handler, bufferSize, options.onDrop, (s) => {
      this.subs = this.subs.filter((x) => x !== s);
    });
    this.subs.push(sub);
    return sub;
  }

  publish(topic: string, message: T): number {
    const words = splitWords(topic, false);
    // Snapshot so (un)subscribing inside a handler doesn't change this delivery.
    const targets = this.subs.filter((s) => matchWords(s.words, words));
    for (const s of targets) if (s.active) s.offer(message, topic);
    return targets.length;
  }

  subscriberCount(): number {
    return this.subs.length;
  }
}
