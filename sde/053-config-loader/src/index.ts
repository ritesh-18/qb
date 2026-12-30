// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type PlainObject = { [key: string]: unknown };
export type Env = Record<string, string | undefined>;

export type FieldType = 'string' | 'number' | 'boolean' | 'json';

export interface FieldSpec {
  type: FieldType;
  required?: boolean;
  secret?: boolean; // L3
}

export type Schema = Record<string, FieldSpec>;

export interface LoadOptions {
  defaults?: PlainObject;
  file?: PlainObject;
  env?: Env;
  envPrefix?: string; // default 'APP_'
  schema?: Schema; // L2
}

export interface ConfigChange {
  path: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface ConfigManagerOptions {
  defaults?: PlainObject;
  schema?: Schema;
  envPrefix?: string;
  readFile: () => PlainObject;
  readEnv: () => Env;
  onListenerError?: (err: unknown) => void;
}

export class ConfigError extends Error {
  constructor(readonly issues: string[]) {
    super(`invalid config: ${issues.join('; ')}`);
    this.name = 'ConfigError';
  }
}

export const REDACTED = '[REDACTED]';

// ---------- L1 ----------

export function deepMerge(...sources: PlainObject[]): PlainObject {
  throw new Error('TODO');
}

export function envToObject(env: Env, prefix = 'APP_'): PlainObject {
  throw new Error('TODO');
}

export function getPath(obj: PlainObject, path: string): unknown {
  throw new Error('TODO');
}

export function loadConfig(opts: LoadOptions): PlainObject {
  throw new Error('TODO');
}

// ---------- L2 ----------

export function validate(config: PlainObject, schema: Schema): PlainObject {
  throw new Error('TODO');
}

// ---------- L3 ----------

export class ConfigManager {
  constructor(opts: ConfigManagerOptions) {
    throw new Error('TODO: implement ConfigManager');
  }

  get(path: string): unknown {
    throw new Error('TODO');
  }

  snapshot(): PlainObject {
    throw new Error('TODO');
  }

  onChange(listener: (changes: ConfigChange[]) => void): () => void {
    throw new Error('TODO');
  }

  reload(): ConfigChange[] {
    throw new Error('TODO');
  }

  dump(): PlainObject {
    throw new Error('TODO');
  }
}
