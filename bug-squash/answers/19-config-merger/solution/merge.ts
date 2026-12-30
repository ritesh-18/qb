export type Json = Record<string, unknown>;

export function isPlainObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Returns a new object: `source` layered on top of `target`.
 * Nested objects are merged key by key. Anything else (numbers, strings, arrays)
 * in `source` replaces the value in `target`. Neither input is modified.
 */
export function deepMerge(target: Json, source: Json): Json {
  const out: Json = { ...target };
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue;
    const current = out[key];
    out[key] = isPlainObject(current) && isPlainObject(value) ? deepMerge(current, value) : value;
  }
  return out;
}

export function getPath(obj: Json, path: string[]): unknown {
  let current: unknown = obj;
  for (const segment of path) {
    if (!isPlainObject(current)) return undefined;
    current = current[segment];
  }
  return current;
}

export function setPath(obj: Json, path: string[], value: unknown): void {
  let current = obj;
  path.forEach((segment, i) => {
    if (i === path.length - 1) {
      current[segment] = value;
      return;
    }
    if (!isPlainObject(current[segment])) current[segment] = {};
    current = current[segment] as Json;
  });
}
