// Write your solution here. Keep exported names and signatures.

// ---------- L1 ----------

export function extractJson(text: string): string | null {
  throw new Error('TODO');
}

export function parseLlmJson(text: string): unknown {
  throw new Error('TODO');
}

// ---------- L2 ----------

export function repairJson(text: string): string {
  throw new Error('TODO');
}

export function parseLenient(text: string): unknown {
  throw new Error('TODO');
}

// ---------- L3 ----------

export type Schema =
  | { type: 'object'; properties: Record<string, Schema>; required?: string[] }
  | { type: 'array'; items: Schema }
  | { type: 'string' | 'number' | 'integer' | 'boolean' | 'null'; enum?: unknown[] };

export type Issue = { path: string; message: string };

export function validate(value: unknown, schema: Schema, path = '$'): Issue[] {
  throw new Error('TODO');
}

export const REPAIR_INSTRUCTION =
  'Your previous response was not valid. Fix these problems and reply with only the corrected JSON, with no explanation and no code fences.';

export function buildRepairPrompt(previousOutput: string, issues: Issue[], schema: Schema, maxEchoChars = 2000): string {
  throw new Error('TODO');
}

export type CheckResult = { ok: true; value: unknown } | { ok: false; issues: Issue[]; repairPrompt: string };

export function checkLlmOutput(text: string, schema: Schema): CheckResult {
  throw new Error('TODO');
}
