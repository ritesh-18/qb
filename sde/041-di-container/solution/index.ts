export type Lifetime = 'singleton' | 'transient' | 'scoped';

export class Token<T> {
  /** Type-only marker so resolve(token) knows what it returns. */
  declare readonly _type: T;
  constructor(readonly name: string) {}
  toString(): string {
    return this.name;
  }
}

export function createToken<T>(name: string): Token<T> {
  return new Token<T>(name);
}

export type Provider<T> =
  | { useValue: T }
  | {
      useFactory: (c: Container) => T;
      lifetime?: Lifetime; // default 'singleton'
      dispose?: (instance: T) => void | Promise<void>;
    };

export class ResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResolutionError';
  }
}

export class CircularDependencyError extends Error {
  constructor(readonly path: string[]) {
    super(`Circular dependency: ${path.join(' -> ')}`);
    this.name = 'CircularDependencyError';
  }
}

interface Registration<T> {
  provider: Provider<T>;
  owner: Container; // the container the provider was registered on
}

interface Disposable {
  instance: unknown;
  dispose: (instance: any) => void | Promise<void>;
}

export class Container {
  private readonly registrations = new Map<Token<any>, Registration<any>>();
  private readonly cache = new Map<Token<any>, unknown>(); // singletons (root) or scoped instances
  private readonly disposables: Disposable[] = []; // in creation order
  private readonly children = new Set<Container>();
  private readonly resolving: Token<any>[]; // shared by the whole tree: the current resolution chain
  private disposed = false;

  constructor(private readonly parent?: Container) {
    this.resolving = parent ? parent.resolving : [];
  }

  get isRoot(): boolean {
    return this.parent === undefined;
  }

  register<T>(token: Token<T>, provider: Provider<T>): this {
    this.assertAlive();
    this.registrations.set(token, { provider, owner: this });
    this.cache.delete(token); // re-registering replaces any cached instance
    return this;
  }

  has(token: Token<any>): boolean {
    return this.findRegistration(token) !== undefined;
  }

  createScope(): Container {
    this.assertAlive();
    const child = new Container(this);
    this.children.add(child);
    return child;
  }

  resolve<T>(token: Token<T>): T {
    this.assertAlive();
    const reg = this.findRegistration(token);
    if (!reg) throw new ResolutionError(`No provider for ${token.name}`);
    const p = reg.provider;
    if ('useValue' in p) return p.useValue;

    const lifetime = p.lifetime ?? 'singleton';
    // Singletons live in the container that registered them; scoped instances live in the
    // nearest scope; transients are created fresh and owned by the container that asked.
    let home: Container;
    if (lifetime === 'singleton') home = reg.owner;
    else if (lifetime === 'scoped') {
      if (this.isRoot) throw new ResolutionError(`Cannot resolve scoped ${token.name} from the root container; create a scope`);
      home = this;
    } else home = this;

    if (lifetime !== 'transient' && home.cache.has(token)) return home.cache.get(token) as T;

    if (this.resolving.includes(token)) {
      const start = this.resolving.indexOf(token);
      throw new CircularDependencyError([...this.resolving.slice(start), token].map((t) => t.name));
    }
    this.resolving.push(token);
    let instance: T;
    try {
      // The factory sees its home container, so a singleton can't capture scoped services.
      instance = p.useFactory(home);
    } finally {
      this.resolving.pop();
    }
    if (lifetime !== 'transient') home.cache.set(token, instance);
    if (p.dispose) home.disposables.push({ instance, dispose: p.dispose });
    return instance;
  }

  /** Disposes child scopes first, then own instances in reverse creation order. */
  async dispose(): Promise<void> {
    if (this.disposed) return;
    const errors: unknown[] = [];
    for (const child of [...this.children].reverse()) {
      try {
        await child.dispose();
      } catch (e) {
        errors.push(e);
      }
    }
    this.disposed = true;
    for (const d of [...this.disposables].reverse()) {
      try {
        await d.dispose(d.instance);
      } catch (e) {
        errors.push(e);
      }
    }
    this.disposables.length = 0;
    this.cache.clear();
    this.parent?.children.delete(this);
    if (errors.length) throw new AggregateError(errors, 'errors while disposing');
  }

  private findRegistration(token: Token<any>): Registration<any> | undefined {
    for (let c: Container | undefined = this; c; c = c.parent) {
      const reg = c.registrations.get(token);
      if (reg) return reg;
    }
    return undefined;
  }

  private assertAlive(): void {
    if (this.disposed) throw new Error('container has been disposed');
  }
}
