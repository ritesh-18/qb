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
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SECRET_KEY_PATTERN = /(password|secret|token|api_?key)/i;

function isPlainObject(v: unknown): v is PlainObject {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function clone(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(clone);
  if (isPlainObject(v)) {
    const out: PlainObject = {};
    for (const [k, val] of Object.entries(v)) out[k] = clone(val);
    return out;
  }
  return v;
}

// ---------- L1 ----------

export function deepMerge(...sources: PlainObject[]): PlainObject {
  const out: PlainObject = {};
  for (const src of sources) mergeInto(out, src);
  return out;
}

function mergeInto(target: PlainObject, src: PlainObject): void {
  for (const [key, value] of Object.entries(src)) {
    if (FORBIDDEN_KEYS.has(key) || value === undefined) continue;
    const existing = target[key];
    if (isPlainObject(value)) {
      const base: PlainObject = isPlainObject(existing) ? existing : {};
      target[key] = base;
      mergeInto(base, value);
    } else {
      target[key] = clone(value); // arrays and scalars replace
    }
  }
}

function toCamel(segment: string): string {
  return segment.toLowerCase().replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

export function envToObject(env: Env, prefix = 'APP_'): PlainObject {
  const out: PlainObject = {};
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined || !name.startsWith(prefix)) continue;
    const segments = name.slice(prefix.length).split('__');
    if (segments.some((s) => s === '')) continue;
    const keys = segments.map(toCamel);
    if (keys.some((k) => FORBIDDEN_KEYS.has(k))) continue;
    let node = out;
    for (const k of keys.slice(0, -1)) {
      if (!isPlainObject(node[k])) node[k] = {};
      node = node[k] as PlainObject;
    }
    node[keys[keys.length - 1]!] = value;
  }
  return out;
}

export function getPath(obj: PlainObject, path: string): unknown {
  let node: unknown = obj;
  for (const k of path.split('.')) {
    if (!isPlainObject(node)) return undefined;
    node = node[k];
  }
  return node;
}

function setPath(obj: PlainObject, path: string, value: unknown): void {
  const keys = path.split('.');
  let node = obj;
  for (const k of keys.slice(0, -1)) {
    if (!isPlainObject(node[k])) node[k] = {};
    node = node[k] as PlainObject;
  }
  node[keys[keys.length - 1]!] = value;
}

// ---------- L2 ----------

const TRUE = new Set(['true', '1', 'yes', 'on']);
const FALSE = new Set(['false', '0', 'no', 'off']);

function coerce(path: string, raw: unknown, type: FieldType, issues: string[]): unknown {
  switch (type) {
    case 'string':
      if (typeof raw === 'string') return raw;
      break;
    case 'number': {
      if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
      if (typeof raw === 'string' && raw.trim() !== '') {
        const n = Number(raw.trim());
        if (Number.isFinite(n)) return n;
      }
      break;
    }
    case 'boolean': {
      if (typeof raw === 'boolean') return raw;
      if (typeof raw === 'string') {
        const s = raw.trim().toLowerCase();
        if (TRUE.has(s)) return true;
        if (FALSE.has(s)) return false;
      }
      break;
    }
    case 'json': {
      if (typeof raw !== 'string') return raw;
      try {
        return JSON.parse(raw);
      } catch {
        issues.push(`${path}: invalid JSON`);
        return undefined;
      }
    }
  }
  issues.push(`${path}: expected ${type}, got ${JSON.stringify(raw)}`);
  return undefined;
}

export function validate(config: PlainObject, schema: Schema): PlainObject {
  const out = clone(config) as PlainObject;
  const issues: string[] = [];
  for (const [path, spec] of Object.entries(schema)) {
    const raw = getPath(out, path);
    if (raw === undefined) {
      if (spec.required) issues.push(`${path}: required`);
      continue;
    }
    const value = coerce(path, raw, spec.type, issues);
    if (value !== undefined) setPath(out, path, value);
  }
  if (issues.length > 0) throw new ConfigError(issues);
  return out;
}

export function loadConfig(opts: LoadOptions): PlainObject {
  const merged = deepMerge(opts.defaults ?? {}, opts.file ?? {}, envToObject(opts.env ?? {}, opts.envPrefix ?? 'APP_'));
  return opts.schema ? validate(merged, opts.schema) : merged;
}

// ---------- L3 ----------

function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const child of Object.values(v)) deepFreeze(child);
    Object.freeze(v);
  }
  return v;
}

function leaves(obj: unknown, prefix: string, out: Map<string, unknown>): Map<string, unknown> {
  if (isPlainObject(obj)) {
    for (const [k, v] of Object.entries(obj)) leaves(v, prefix ? `${prefix}.${k}` : k, out);
  } else if (prefix) {
    out.set(prefix, obj);
  }
  return out;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
  return Object.is(a, b);
}

export class ConfigManager {
  private config: PlainObject;
  private readonly listeners = new Set<(changes: ConfigChange[]) => void>();
  private readonly secretPaths: Set<string>;

  constructor(private readonly opts: ConfigManagerOptions) {
    this.secretPaths = new Set(
      Object.entries(opts.schema ?? {})
        .filter(([, s]) => s.secret)
        .map(([p]) => p),
    );
    this.config = this.load();
  }

  private load(): PlainObject {
    const cfg = loadConfig({
      defaults: this.opts.defaults,
      file: this.opts.readFile(),
      env: this.opts.readEnv(),
      envPrefix: this.opts.envPrefix,
      schema: this.opts.schema,
    });
    return deepFreeze(cfg);
  }

  private isSecret(path: string): boolean {
    if (this.secretPaths.has(path)) return true;
    return path.split('.').some((k) => SECRET_KEY_PATTERN.test(k));
  }

  get(path: string): unknown {
    return getPath(this.config, path);
  }

  snapshot(): PlainObject {
    return this.config;
  }

  onChange(listener: (changes: ConfigChange[]) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  reload(): ConfigChange[] {
    // If loading or validation throws, this.config is untouched: the old config stays live.
    const next = this.load();
    const before = leaves(this.config, '', new Map());
    const after = leaves(next, '', new Map());
    const paths = [...new Set([...before.keys(), ...after.keys()])].sort();
    const changes: ConfigChange[] = [];
    for (const path of paths) {
      const oldValue = before.get(path);
      const newValue = after.get(path);
      if (sameValue(oldValue, newValue)) continue;
      const hide = this.isSecret(path);
      changes.push({
        path,
        oldValue: hide && oldValue !== undefined ? REDACTED : oldValue,
        newValue: hide && newValue !== undefined ? REDACTED : newValue,
      });
    }
    this.config = next;
    if (changes.length > 0) {
      for (const l of [...this.listeners]) {
        try {
          l(changes);
        } catch (err) {
          this.opts.onListenerError?.(err);
        }
      }
    }
    return changes;
  }

  dump(): PlainObject {
    const out = clone(this.config) as PlainObject;
    for (const [path] of leaves(out, '', new Map())) {
      if (this.isSecret(path)) setPath(out, path, REDACTED);
    }
    return out;
  }
}
