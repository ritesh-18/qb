// Write your solution here. Keep exported names and signatures.

export type Role = 'system' | 'user' | 'assistant';
export type ChatNode = {
  readonly id: string;
  readonly parentId: string | null;
  readonly role: Role;
  readonly content: string;
  readonly createdAt: number;
};
export type TreeOptions = { idGen?: () => string; now?: () => number };
export type TreeStats = { nodes: number; leaves: number; branchPoints: number; maxDepth: number };

export class ConversationTree {
  constructor(opts: TreeOptions = {}) {
    throw new Error('TODO: implement ConversationTree');
  }

  // ---------- L1 ----------

  add(parentId: string | null, role: Role, content: string): ChatNode {
    throw new Error('TODO');
  }

  get(id: string): ChatNode | undefined {
    throw new Error('TODO');
  }

  children(id: string | null): ChatNode[] {
    throw new Error('TODO');
  }

  pathTo(id: string): ChatNode[] {
    throw new Error('TODO');
  }

  // ---------- L2 ----------

  edit(id: string, content: string): ChatNode {
    throw new Error('TODO');
  }

  switchTo(id: string): void {
    throw new Error('TODO');
  }

  activePath(): ChatNode[] {
    throw new Error('TODO');
  }

  siblingInfo(id: string): { index: number; total: number } {
    throw new Error('TODO');
  }

  // ---------- L3 ----------

  exportThread(leafId?: string): Array<{ role: Role; content: string }> {
    throw new Error('TODO');
  }

  prune(id: string): number {
    throw new Error('TODO');
  }

  stats(): TreeStats {
    throw new Error('TODO');
  }
}
