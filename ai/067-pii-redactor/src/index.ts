// Write your solution here. Keep exported names and signatures.

export type PiiType = 'EMAIL' | 'PHONE' | 'PAN' | 'AADHAAR' | 'CARD'; // PAN, AADHAAR, CARD are L2
export type PiiMatch = { type: PiiType; value: string; start: number; end: number };

// ---------- L1 (+ L2 types) ----------

export function detect(text: string, types?: PiiType[]): PiiMatch[] {
  throw new Error('TODO');
}

export function redact(text: string, opts: { types?: PiiType[] } = {}): { text: string; found: PiiMatch[] } {
  throw new Error('TODO');
}

// ---------- L2 ----------

export function luhnValid(input: string): boolean {
  throw new Error('TODO');
}

// ---------- L3 ----------

export class PiiVault {
  tokenize(text: string, opts: { types?: PiiType[] } = {}): string {
    throw new Error('TODO');
  }

  restore(text: string): string {
    throw new Error('TODO');
  }

  mappings(): Array<{ token: string; type: PiiType; value: string }> {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  clear(): void {
    throw new Error('TODO');
  }
}
