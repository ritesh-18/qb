// Write your solution here. Keep exported names and signatures.

export type BoilerplateOptions = { edgeLines?: number; minFraction?: number };
export type DedupeOptions = { threshold?: number; minLength?: number };

// L1
export function normalizeLine(line: string): string {
  throw new Error('TODO');
}

export function normalizeText(text: string): string {
  throw new Error('TODO');
}

// L2
export function stripBoilerplate(pages: string[], opts: BoilerplateOptions = {}): string[] {
  throw new Error('TODO');
}

// L3
export function jaccard(a: Set<string>, b: Set<string>): number {
  throw new Error('TODO');
}

export function dedupeLines(text: string, opts: DedupeOptions = {}): string {
  throw new Error('TODO');
}

export function normalizeDocument(pages: string[], opts: BoilerplateOptions & DedupeOptions = {}): string {
  throw new Error('TODO');
}
