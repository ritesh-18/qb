// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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

export class ServiceRegistry {
  constructor(opts: RegistryOptions = {}) {
    throw new Error('TODO: implement ServiceRegistry');
  }

  // L1
  register(input: InstanceInput): Instance {
    throw new Error('TODO');
  }

  deregister(service: string, id: string): boolean {
    throw new Error('TODO');
  }

  lookup(service: string, opts: LookupOptions = {}): Instance[] {
    throw new Error('TODO');
  }

  serviceNames(): string[] {
    throw new Error('TODO');
  }

  // L2
  heartbeat(service: string, id: string): boolean {
    throw new Error('TODO');
  }

  sweep(): Instance[] {
    throw new Error('TODO');
  }

  // L3
  watch(service: string, listener: (e: WatchEvent) => void): () => void {
    throw new Error('TODO');
  }
}
