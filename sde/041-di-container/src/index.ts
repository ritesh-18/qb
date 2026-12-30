// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Lifetime = 'singleton' | 'transient' | 'scoped'; // 'transient' and 'scoped' are L2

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
      dispose?: (instance: T) => void | Promise<void>; // L3
    };

export class ResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResolutionError';
  }
}

// L3
export class CircularDependencyError extends Error {
  constructor(readonly path: string[]) {
    super(`Circular dependency: ${path.join(' -> ')}`);
    this.name = 'CircularDependencyError';
  }
}

export class Container {
  register<T>(token: Token<T>, provider: Provider<T>): this {
    throw new Error('TODO');
  }

  has(token: Token<any>): boolean {
    throw new Error('TODO');
  }

  resolve<T>(token: Token<T>): T {
    throw new Error('TODO');
  }

  // L2
  createScope(): Container {
    throw new Error('TODO');
  }

  // L3
  dispose(): Promise<void> {
    throw new Error('TODO');
  }
}
