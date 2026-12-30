export type EvictReason = 'capacity' | 'expired' | 'deleted';

export interface LRUCacheOptions<K, V> {
  capacity: number;
  ttlMs?: number;
  now?: () => number;
  onEvict?: (key: K, value: V, reason: EvictReason) => void;
}

interface Node<K, V> {
  key: K;
  value: V;
  expiresAt: number; // Infinity = never
  prev: Node<K, V> | null;
  next: Node<K, V> | null;
}

/**
 * Hash map for O(1) lookup + doubly linked list for O(1) recency updates.
 * head = most recently used, tail = least recently used.
 */
export class LRUCache<K, V> {
  private readonly map = new Map<K, Node<K, V>>();
  private head: Node<K, V> | null = null;
  private tail: Node<K, V> | null = null;
  private readonly capacity: number;
  private readonly ttlMs?: number;
  private readonly now: () => number;
  private readonly onEvict?: LRUCacheOptions<K, V>['onEvict'];
  private expiringCount = 0; // entries with a finite TTL; lets us skip sweeps
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  constructor(options: LRUCacheOptions<K, V>) {
    if (!Number.isInteger(options.capacity) || options.capacity < 1) {
      throw new RangeError('capacity must be an integer >= 1');
    }
    this.capacity = options.capacity;
    this.ttlMs = options.ttlMs;
    this.now = options.now ?? Date.now;
    this.onEvict = options.onEvict;
  }

  get size(): number {
    this.purgeExpired();
    return this.map.size;
  }

  get(key: K): V | undefined {
    const node = this.liveNode(key);
    if (!node) {
      this.misses++;
      return undefined;
    }
    this.hits++;
    this.moveToHead(node);
    return node.value;
  }

  put(key: K, value: V, opts?: { ttlMs?: number }): void {
    const ttl = opts?.ttlMs ?? this.ttlMs;
    const expiresAt = ttl === undefined ? Infinity : this.now() + ttl;
    const existing = this.map.get(key);
    if (existing) {
      existing.value = value; // overwrite is not an eviction
      this.trackExpiry(existing.expiresAt, expiresAt);
      existing.expiresAt = expiresAt;
      this.moveToHead(existing);
      return;
    }
    const node: Node<K, V> = { key, value, expiresAt, prev: null, next: null };
    this.trackExpiry(Infinity, expiresAt);
    this.map.set(key, node);
    this.addToHead(node);
    if (this.map.size > this.capacity) {
      this.purgeExpired(); // prefer dropping dead entries over live ones
      if (this.map.size > this.capacity && this.tail) {
        this.evictions++;
        this.remove(this.tail, 'capacity');
      }
    }
  }

  has(key: K): boolean {
    return this.liveNode(key) !== undefined;
  }

  delete(key: K): boolean {
    const node = this.liveNode(key);
    if (!node) return false;
    this.remove(node, 'deleted');
    return true;
  }

  peek(key: K): V | undefined {
    return this.liveNode(key)?.value;
  }

  keys(): K[] {
    this.purgeExpired();
    const out: K[] = [];
    for (let n = this.head; n; n = n.next) out.push(n.key);
    return out;
  }

  stats(): { hits: number; misses: number; evictions: number } {
    return { hits: this.hits, misses: this.misses, evictions: this.evictions };
  }

  // ---- internals ----

  /** Returns the node if present and not expired; lazily removes expired ones. */
  private liveNode(key: K): Node<K, V> | undefined {
    const node = this.map.get(key);
    if (!node) return undefined;
    if (node.expiresAt <= this.now()) {
      this.remove(node, 'expired');
      return undefined;
    }
    return node;
  }

  private purgeExpired(): void {
    if (this.expiringCount === 0) return; // nothing can have expired
    const t = this.now();
    for (const node of [...this.map.values()]) {
      if (node.expiresAt <= t) this.remove(node, 'expired');
    }
  }

  private remove(node: Node<K, V>, reason: EvictReason): void {
    this.trackExpiry(node.expiresAt, Infinity);
    this.unlink(node);
    this.map.delete(node.key);
    this.onEvict?.(node.key, node.value, reason);
  }

  private trackExpiry(before: number, after: number): void {
    if (before !== Infinity) this.expiringCount--;
    if (after !== Infinity) this.expiringCount++;
  }

  private moveToHead(node: Node<K, V>): void {
    if (this.head === node) return;
    this.unlink(node);
    this.addToHead(node);
  }

  private addToHead(node: Node<K, V>): void {
    node.prev = null;
    node.next = this.head;
    if (this.head) this.head.prev = node;
    this.head = node;
    if (!this.tail) this.tail = node;
  }

  private unlink(node: Node<K, V>): void {
    if (node.prev) node.prev.next = node.next;
    else this.head = node.next;
    if (node.next) node.next.prev = node.prev;
    else this.tail = node.prev;
    node.prev = node.next = null;
  }
}
