import { randomBytes } from 'node:crypto';

export interface Session {
  id: string;
  userId: string;
  data: Record<string, unknown>;
  createdAt: number;
  lastAccessAt: number;
  version: number;
}

export interface SessionStoreOptions {
  idleTimeoutMs: number;
  absoluteTimeoutMs?: number; // L2
  maxSessionsPerUser?: number; // L2
  now?: () => number;
  generateId?: () => string;
}

export class SessionConflictError extends Error {
  constructor(readonly keys: string[]) {
    super(`session conflict on keys: ${keys.join(', ')}`);
    this.name = 'SessionConflictError';
  }
}

interface Entry extends Session {
  keyVersions: Map<string, number>; // version at which each key last changed
}

export class SessionStore {
  private readonly sessions = new Map<string, Entry>();
  private readonly byUser = new Map<string, Set<string>>(); // insertion order = creation order
  private readonly now: () => number;
  private readonly generateId: () => string;

  constructor(private readonly options: SessionStoreOptions) {
    if (!(options.idleTimeoutMs > 0)) throw new RangeError('idleTimeoutMs must be positive');
    if (options.maxSessionsPerUser !== undefined && !(options.maxSessionsPerUser >= 1)) {
      throw new RangeError('maxSessionsPerUser must be at least 1');
    }
    this.now = options.now ?? Date.now;
    this.generateId = options.generateId ?? (() => randomBytes(16).toString('hex'));
  }

  create(userId: string, data: Record<string, unknown> = {}): Session {
    const max = this.options.maxSessionsPerUser;
    if (max !== undefined) {
      const live = this.liveIdsForUser(userId);
      // Evict oldest first until there's room for the new one.
      while (live.length >= max) this.remove(live.shift()!);
    }
    const t = this.now();
    const entry: Entry = {
      id: this.uniqueId(),
      userId,
      data: structuredClone(data),
      createdAt: t,
      lastAccessAt: t,
      version: 1,
      keyVersions: new Map(),
    };
    this.insert(entry);
    return snapshot(entry);
  }

  /** Returns a copy and slides the idle timeout. */
  get(id: string): Session | undefined {
    const e = this.live(id);
    if (!e) return undefined;
    e.lastAccessAt = this.now();
    return snapshot(e);
  }

  destroy(id: string): boolean {
    if (!this.live(id)) return false;
    this.remove(id);
    return true;
  }

  listUserSessions(userId: string): Session[] {
    return this.liveIdsForUser(userId).map((id) => snapshot(this.sessions.get(id)!));
  }

  destroyAllForUser(userId: string): number {
    const ids = this.liveIdsForUser(userId);
    for (const id of ids) this.remove(id);
    return ids.length;
  }

  /** Issues a new id for the same session (call it on login and privilege changes). */
  regenerate(id: string): Session | undefined {
    const e = this.live(id);
    if (!e) return undefined;
    this.remove(id);
    // createdAt is kept, so regenerating can't extend the absolute timeout.
    const next: Entry = { ...e, id: this.uniqueId(), lastAccessAt: this.now(), keyVersions: new Map(e.keyVersions) };
    this.insert(next);
    return snapshot(next);
  }

  /**
   * Applies a patch written against `expectedVersion`. Succeeds if none of the patched keys
   * changed since then (so concurrent writes to different keys merge). `undefined` deletes a key.
   */
  update(id: string, patch: Record<string, unknown>, expectedVersion: number): Session {
    const e = this.live(id);
    if (!e) throw new Error(`session ${id} not found`);
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1 || expectedVersion > e.version) {
      throw new RangeError(`invalid expectedVersion ${expectedVersion}`);
    }
    const keys = Object.keys(patch);
    const conflicts = keys.filter((k) => (e.keyVersions.get(k) ?? 0) > expectedVersion);
    if (conflicts.length) throw new SessionConflictError(conflicts);
    e.version++;
    for (const k of keys) {
      const v = patch[k];
      if (v === undefined) delete e.data[k];
      else e.data[k] = structuredClone(v);
      e.keyVersions.set(k, e.version);
    }
    e.lastAccessAt = this.now();
    return snapshot(e);
  }

  // ---- internals ----

  private live(id: string): Entry | undefined {
    const e = this.sessions.get(id);
    if (!e) return undefined;
    const t = this.now();
    const idle = t - e.lastAccessAt >= this.options.idleTimeoutMs;
    const abs = this.options.absoluteTimeoutMs !== undefined && t - e.createdAt >= this.options.absoluteTimeoutMs;
    if (idle || abs) {
      this.remove(id);
      return undefined;
    }
    return e;
  }

  private liveIdsForUser(userId: string): string[] {
    // Oldest first. The sort is stable, so ties keep creation order.
    return [...(this.byUser.get(userId) ?? [])]
      .filter((id) => this.live(id))
      .sort((a, b) => this.sessions.get(a)!.createdAt - this.sessions.get(b)!.createdAt);
  }

  private insert(e: Entry): void {
    this.sessions.set(e.id, e);
    let set = this.byUser.get(e.userId);
    if (!set) this.byUser.set(e.userId, (set = new Set()));
    set.add(e.id);
  }

  private remove(id: string): void {
    const e = this.sessions.get(id);
    if (!e) return;
    this.sessions.delete(id);
    const set = this.byUser.get(e.userId);
    set?.delete(id);
    if (set && set.size === 0) this.byUser.delete(e.userId);
  }

  private uniqueId(): string {
    for (;;) {
      const id = this.generateId();
      if (!this.sessions.has(id)) return id;
    }
  }
}

function snapshot(e: Entry): Session {
  return {
    id: e.id,
    userId: e.userId,
    data: structuredClone(e.data),
    createdAt: e.createdAt,
    lastAccessAt: e.lastAccessAt,
    version: e.version,
  };
}
