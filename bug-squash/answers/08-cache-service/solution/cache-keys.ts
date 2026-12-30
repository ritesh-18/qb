/**
 * Builds a cache key from parts. The encoding must be unambiguous:
 * ('a-b', 'c') and ('a', 'b-c') must give different keys, whatever
 * characters the parts contain. JSON quotes and escapes each part.
 */
export function cacheKey(...parts: string[]): string {
  return JSON.stringify(parts);
}
