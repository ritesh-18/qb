import { ConfigError } from './validate';
import { getPath, setPath, type Json } from './merge';

export const ENV_PREFIX = 'APP__';

/** APP__DB__POOL_SIZE -> ['db', 'poolSize']. Returns null for variables that aren't ours. */
export function envPath(name: string): string[] | null {
  if (!name.startsWith(ENV_PREFIX)) return null;
  return name
    .slice(ENV_PREFIX.length)
    .split('__')
    .map((segment) => segment.toLowerCase().replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase()));
}

/** Environment variables are always strings. Convert using the type of the value being overridden. */
export function coerce(raw: string, current: unknown, name: string): unknown {
  const kind = current === undefined ? 'string' : Array.isArray(current) ? 'array' : typeof current;
  switch (kind) {
    case 'number': {
      const n = Number(raw);
      if (raw.trim() === '' || !Number.isFinite(n)) throw new ConfigError(`${name} must be a number, got "${raw}"`);
      return n;
    }
    case 'boolean': {
      const v = raw.trim().toLowerCase();
      if (v === 'true' || v === '1' || v === 'yes') return true;
      if (v === 'false' || v === '0' || v === 'no') return false;
      throw new ConfigError(`${name} must be true or false, got "${raw}"`);
    }
    case 'array':
      return raw
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item !== '');
    default:
      return raw;
  }
}

/** Builds the env layer as a nested object, using `base` to decide each value's type. */
export function envOverrides(env: Record<string, string | undefined>, base: Json): Json {
  const out: Json = {};
  for (const [name, raw] of Object.entries(env)) {
    if (raw === undefined) continue;
    const path = envPath(name);
    if (!path) continue;
    setPath(out, path, coerce(raw, getPath(base, path), name));
  }
  return out;
}
