// Write your solution here. Keep exported names and signatures.

export interface Triple {
  s: string;
  p: string;
  o: string;
}

export interface Pattern {
  s?: string;
  p?: string;
  o?: string;
}

export class KnowledgeGraph {
  constructor() {
    throw new Error('TODO: implement KnowledgeGraph');
  }

  // L1
  add(s: string, p: string, o: string): boolean {
    throw new Error('TODO');
  }

  has(s: string, p: string, o: string): boolean {
    throw new Error('TODO');
  }

  remove(s: string, p: string, o: string): boolean {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }

  query(pattern: Pattern = {}): Triple[] {
    throw new Error('TODO');
  }

  // L2
  neighbors(entity: string): string[] {
    throw new Error('TODO');
  }

  twoHop(start: string, p1: string, p2: string): string[] {
    throw new Error('TODO');
  }

  findPaths(from: string, to: string, maxHops = 2): Triple[][] {
    throw new Error('TODO');
  }

  // L3
  resolve(name: string): string {
    throw new Error('TODO');
  }

  addAlias(alias: string, canonical: string): void {
    throw new Error('TODO');
  }

  merge(keep: string, drop: string): number {
    throw new Error('TODO');
  }

  aliasesOf(entity: string): string[] {
    throw new Error('TODO');
  }
}
