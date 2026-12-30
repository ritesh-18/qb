// Write your solution here. Keep exported names and signatures.

export type Turn = { role: 'user' | 'assistant'; content: string };
export type Llm = (prompt: string) => Promise<string>;
export type Scored = { id: string; score: number };
export type Search = (query: string, k: number) => Promise<Scored[]>;
export type Embed = (text: string) => Promise<number[]>;
export type VectorSearch = (vector: number[], k: number) => Promise<Scored[]>;

export type RewriterOptions = {
  llm: Llm;
  maxHistory?: number; // default 6
  search?: Search; // L2
  embed?: Embed; // L3
  vectorSearch?: VectorSearch; // L3
};
export type HydeResult = { results: Scored[]; usedHypothetical: boolean };

// L1
export function buildRewritePrompt(history: Turn[], question: string, maxHistory = 6): string {
  throw new Error('TODO');
}

// L2
export function buildExpandPrompt(question: string, n: number): string {
  throw new Error('TODO');
}

export function parseQueryList(text: string): string[] {
  throw new Error('TODO');
}

// L3
export function buildHydePrompt(question: string): string {
  throw new Error('TODO');
}

export class QueryRewriter {
  constructor(opts: RewriterOptions) {
    throw new Error('TODO: implement QueryRewriter');
  }

  // L1
  async rewrite(history: Turn[], question: string): Promise<string> {
    throw new Error('TODO');
  }

  // L2
  async expand(question: string, n: number): Promise<string[]> {
    throw new Error('TODO');
  }

  async multiSearch(question: string, n: number, k: number): Promise<Scored[]> {
    throw new Error('TODO');
  }

  // L3
  async hydeSearch(question: string, k: number): Promise<HydeResult> {
    throw new Error('TODO');
  }
}
