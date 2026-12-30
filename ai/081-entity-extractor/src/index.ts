// Write your solution here. Keep exported names and signatures.

export type EntityType = 'date' | 'amount' | 'email';

export interface Money {
  currency: 'INR' | 'USD';
  value: number;
}

export interface Entity {
  type: EntityType;
  text: string;
  /** UTF-16 offsets, so text.slice(start, end) === entity.text */
  start: number;
  end: number;
  /** L2: ISO date, Money, or lowercased email. */
  normalized: string | Money;
  /** L3: how sure the rule is, 0..1. */
  confidence: number;
}

// L1 (minConfidence is L3)
export function extractEntities(text: string, opts: { minConfidence?: number } = {}): Entity[] {
  throw new Error('TODO');
}

// L2
export function normalizeDate(raw: string): string | null {
  throw new Error('TODO');
}

// L2
export function parseAmount(raw: string): Money | null {
  throw new Error('TODO');
}

// L3
export function highlight(
  text: string,
  entities: Entity[],
  render: (e: Entity) => string = (e) => `[[${e.type}:${e.text}]]`,
): string {
  throw new Error('TODO');
}
