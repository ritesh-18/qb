// Write your solution here. Keep exported names and signatures.

export type Message = { role: 'system' | 'user' | 'assistant'; content: string };

export class BPETokenizer {
  constructor(merges: Array<[number, number]>) {
    throw new Error('TODO: implement BPETokenizer');
  }

  // L2
  static train(corpus: string, vocabSize: number): BPETokenizer {
    throw new Error('TODO');
  }

  get merges(): ReadonlyArray<readonly [number, number]> {
    throw new Error('TODO');
  }

  get vocabSize(): number {
    throw new Error('TODO');
  }

  // L1
  encode(text: string): number[] {
    throw new Error('TODO');
  }

  decode(ids: number[]): string {
    throw new Error('TODO');
  }

  count(text: string): number {
    throw new Error('TODO');
  }

  // L3
  countMessages(messages: Message[]): number {
    throw new Error('TODO');
  }

  fitToBudget(messages: Message[], maxTokens: number): Message[] {
    throw new Error('TODO');
  }

  cacheStats(): { hits: number; misses: number } {
    throw new Error('TODO');
  }
}
