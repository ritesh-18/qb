// Write your solution here. Keep exported names and signatures.

export type EstimateMethod = 'chars' | 'words' | 'max';

export type ModelInfo = {
  contextWindow: number;
  maxOutputTokens?: number;
  inputPer1M: number; // USD per 1M input tokens
  outputPer1M: number; // USD per 1M output tokens
  cachedInputPer1M?: number; // USD per 1M cached input tokens
};

export type FitResult = {
  fits: boolean;
  reason: 'ok' | 'context' | 'output-limit';
  promptTokens: number;
  outputTokens: number;
  total: number;
  remaining: number;
};

export type Usage = { inputTokens: number; outputTokens: number; cachedInputTokens?: number };
export type CostBreakdown = { input: number; cachedInput: number; output: number; total: number };

// L1
export function countWords(text: string): number {
  throw new Error('TODO');
}

export function estimateTokens(text: string, method: EstimateMethod = 'max'): number {
  throw new Error('TODO');
}

export class TokenBudget {
  // L2
  constructor(
    models: Record<string, ModelInfo>,
    opts: { estimate?: (text: string) => number; safetyMargin?: number } = {},
  ) {
    throw new Error('TODO');
  }

  promptTokens(prompt: string): number {
    throw new Error('TODO');
  }

  check(model: string, prompt: string, maxOutputTokens: number): FitResult {
    throw new Error('TODO');
  }

  maxPromptTokens(model: string, maxOutputTokens: number): number {
    throw new Error('TODO');
  }

  // L3
  cost(model: string, usage: Usage): CostBreakdown {
    throw new Error('TODO');
  }

  worstCaseCost(model: string, prompt: string, maxOutputTokens: number): number {
    throw new Error('TODO');
  }

  cheapestFitting(prompt: string, maxOutputTokens: number): string | null {
    throw new Error('TODO');
  }
}
