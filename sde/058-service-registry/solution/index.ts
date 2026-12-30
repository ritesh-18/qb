export interface InstanceInput {
  service: string;
  id: string;
  host: string;
  port: number;
  zone?: string;
  metadata?: Record<string, string>;
}

export interface Instance extends InstanceInput {
  registeredAt: number;
  lastHeartbeat: number;
}

export interface WatchEvent {
  type: 'added' | 'updated' | 'removed';
  instance: Instance;
  reason?: 'deregistered' | 'expired'; // only for 'removed'
}

export interface RegistryOptions {
  ttlMs?: number; // L2, default Infinity (no expiry)
  now?: () => number;
  minPerZone?: number; // L3, default 1
  onListenerError?: (err: unknown) => void;
}

export interface LookupOptions {
  zone?: string; // L3
}

function copy(i: Instance): Instance {
  return { ...i, ...(i.metadata && { metadata: { ...i.metadata } }) };
}

function sameEndpoint(a: Instance, b: InstanceInput): boolean {
  return (
    a.host === b.host &&
    a.port === b.port &&
    a.zone === b.zone &&
    JSON.stringify(a.metadata ?? {}) === JSON.stringify(b.metadata ?? {})
  );
}

export class ServiceRegistry {
  private readonly services = new Map<string, Map<string, Instance>>();
  private readonly watchers = new Map<string, Set<(e: WatchEvent) => void>>();
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly minPerZone: number;

  constructor(private readonly opts: RegistryOptions = {}) {
    this.ttlMs = opts.ttlMs ?? Infinity;
    this.now = opts.now ?? Date.now;
    this.minPerZone = opts.minPerZone ?? 1;
    if (!(this.ttlMs > 0)) throw new RangeError('ttlMs must be > 0');
  }

  // ---------- L1 ----------

  register(input: InstanceInput): Instance {
    if (!input.service || !input.id || !input.host) throw new Error('service, id and host are required');
    if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535) {
      throw new RangeError('port must be an integer from 1 to 65535');
    }
    this.purge(input.service);
    let instances = this.services.get(input.service);
    if (!instances) {
      instances = new Map();
      this.services.set(input.service, instances);
    }
    const now = this.now();
    const existing = instances.get(input.id);
    const instance: Instance = {
      ...input,
      ...(input.metadata && { metadata: { ...input.metadata } }),
      registeredAt: existing?.registeredAt ?? now,
      lastHeartbeat: now,
    };
    instances.set(input.id, instance);
    if (!existing) this.emit(input.service, { type: 'added', instance: copy(instance) });
    else if (!sameEndpoint(existing, input)) this.emit(input.service, { type: 'updated', instance: copy(instance) });
    return copy(instance);
  }

  deregister(service: string, id: string): boolean {
    this.purge(service);
    const instances = this.services.get(service);
    const inst = instances?.get(id);
    if (!instances || !inst) return false;
    instances.delete(id);
    if (instances.size === 0) this.services.delete(service);
    this.emit(service, { type: 'removed', instance: copy(inst), reason: 'deregistered' });
    return true;
  }

  lookup(service: string, opts: LookupOptions = {}): Instance[] {
    this.purge(service);
    const all = [...(this.services.get(service)?.values() ?? [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    if (opts.zone !== undefined) {
      const local = all.filter((i) => i.zone === opts.zone);
      // Prefer the caller's zone, but fall back to everything if the zone is too thin.
      if (local.length >= this.minPerZone) return local.map(copy);
    }
    return all.map(copy);
  }

  serviceNames(): string[] {
    for (const s of [...this.services.keys()]) this.purge(s);
    return [...this.services.keys()].sort();
  }

  // ---------- L2 ----------

  heartbeat(service: string, id: string): boolean {
    this.purge(service);
    const inst = this.services.get(service)?.get(id);
    if (!inst) return false; // expired instances must register again
    inst.lastHeartbeat = this.now();
    return true;
  }

  sweep(): Instance[] {
    const removed: Instance[] = [];
    for (const s of [...this.services.keys()]) removed.push(...this.purge(s));
    return removed;
  }

  private isExpired(i: Instance, now: number): boolean {
    return now - i.lastHeartbeat >= this.ttlMs;
  }

  private purge(service: string): Instance[] {
    const instances = this.services.get(service);
    if (!instances) return [];
    const now = this.now();
    const removed: Instance[] = [];
    for (const [id, inst] of instances) {
      if (this.isExpired(inst, now)) {
        instances.delete(id);
        removed.push(copy(inst));
      }
    }
    if (instances.size === 0) this.services.delete(service);
    for (const inst of removed) this.emit(service, { type: 'removed', instance: inst, reason: 'expired' });
    return removed;
  }

  // ---------- L3 ----------

  watch(service: string, listener: (e: WatchEvent) => void): () => void {
    let set = this.watchers.get(service);
    if (!set) {
      set = new Set();
      this.watchers.set(service, set);
    }
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  }

  private emit(service: string, event: WatchEvent): void {
    for (const l of [...(this.watchers.get(service) ?? [])]) {
      try {
        l(event);
      } catch (err) {
        this.opts.onListenerError?.(err);
      }
    }
  }
}
