// Write your solution here. Keep exported names and signatures.

// Given to you: the error types.
export class TemplateError extends Error {
  override name = 'TemplateError';
}

export class MissingVariableError extends TemplateError {
  override name = 'MissingVariableError';
  constructor(public readonly variable: string) {
    super(`missing variable: ${variable}`);
  }
}

export type Vars = Record<string, unknown>;
export type RenderOptions = {
  escape?: (value: string) => string; // L2
  partials?: Record<string, string>; // L3
  maxDepth?: number; // L3, default 10
};
export type Section = { name: string; content: string; priority: number; required?: boolean };
export type BuildResult = { text: string; included: string[]; dropped: string[]; tokens: number };

// L1 (blocks and escaping are L2, partials are L3)
export function render(template: string, vars: Vars, opts: RenderOptions = {}): string {
  throw new Error('TODO');
}

// L3
export function buildPrompt(
  sections: Section[],
  budget: number,
  countTokens: (text: string) => number,
  separator = '\n\n',
): BuildResult {
  throw new Error('TODO');
}
