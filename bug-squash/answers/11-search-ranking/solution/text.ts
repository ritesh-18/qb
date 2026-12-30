const STOP_WORDS = new Set(['the', 'a', 'an', 'for', 'and', 'of', 'with', 'in']);

/** Lower-cases text and strips accents, so "Café" and "cafe" compare equal. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Splits already-normalized text into search terms, dropping stop words. */
export function tokenize(text: string): string[] {
  return text
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
}

/** Terms for one product field, as a set for fast lookup. */
export function fieldTerms(value: string): Set<string> {
  return new Set(tokenize(normalize(value)));
}
